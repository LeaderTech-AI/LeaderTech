#!/usr/bin/env python3
"""
PDF Combiner — convert Word/Excel/PowerPoint files to PDF and merge them
into a single PDF in whatever order you choose.

Run with no arguments for the desktop app:

    python pdf_combiner.py

Or use it from the command line:

    python pdf_combiner.py report.docx numbers.xlsx cover.pdf -o "Client Pack.pdf"

Output defaults to your Desktop.

Conversion engines, in order of preference:
  * Windows  : Microsoft Word / Excel / PowerPoint via COM (best fidelity)
  * Any OS   : LibreOffice in headless mode
Only one of them needs to be installed.
"""

from __future__ import annotations

import argparse
import os
import platform
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import traceback
from dataclasses import dataclass, field
from pathlib import Path

APP_NAME = "PDF Combiner"
IS_WINDOWS = platform.system() == "Windows"
IS_MAC = platform.system() == "Darwin"

WORD_EXT = {".doc", ".docx", ".docm", ".dot", ".dotx", ".rtf", ".odt", ".txt"}
EXCEL_EXT = {".xls", ".xlsx", ".xlsm", ".xlsb", ".csv", ".ods"}
PPT_EXT = {".ppt", ".pptx", ".pptm", ".odp"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".bmp", ".gif", ".tif", ".tiff"}
SUPPORTED_EXT = WORD_EXT | EXCEL_EXT | PPT_EXT | IMAGE_EXT | {".pdf"}

# Microsoft Office COM constants
WD_EXPORT_PDF = 17
WD_EXPORT_DOCUMENT_CONTENT = 0
WD_EXPORT_CREATE_HEADING_BOOKMARKS = 1
XL_TYPE_PDF = 0
XL_LANDSCAPE = 2
PP_FIXED_FORMAT_PDF = 2


# --------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------

def desktop_dir() -> Path:
    """Best-effort path to the user's Desktop, honouring OneDrive redirection."""
    if IS_WINDOWS:
        try:
            import winreg

            key = winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders",
            )
            value, _ = winreg.QueryValueEx(key, "Desktop")
            winreg.CloseKey(key)
            expanded = Path(os.path.expandvars(value))
            if expanded.is_dir():
                return expanded
        except Exception:
            pass
    candidates = [Path.home() / "Desktop"]
    onedrive = os.environ.get("OneDrive") or os.environ.get("OneDriveCommercial")
    if onedrive:
        candidates.append(Path(onedrive) / "Desktop")
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return Path.home()


def unique_path(path: Path) -> Path:
    """Return `path`, or `path (2)` etc. if something is already there."""
    if not path.exists():
        return path
    stem, suffix, parent = path.stem, path.suffix, path.parent
    for n in range(2, 1000):
        candidate = parent / f"{stem} ({n}){suffix}"
        if not candidate.exists():
            return candidate
    return parent / f"{stem} ({os.getpid()}){suffix}"


def parse_pages(spec: str, total: int) -> list[int]:
    """Turn "1-3,5,8-" into zero-based page indexes. Empty spec means all pages."""
    spec = (spec or "").strip()
    if not spec or spec.lower() == "all":
        return list(range(total))
    pages: list[int] = []
    for chunk in re.split(r"[,\s]+", spec):
        if not chunk:
            continue
        match = re.fullmatch(r"(\d+)?\s*-\s*(\d+)?", chunk)
        if match:
            start = int(match.group(1)) if match.group(1) else 1
            end = int(match.group(2)) if match.group(2) else total
        elif chunk.isdigit():
            start = end = int(chunk)
        else:
            raise ValueError(f"Cannot understand page range {chunk!r}")
        if start > end:
            start, end = end, start
        for page in range(start, end + 1):
            if 1 <= page <= total:
                pages.append(page - 1)
    if not pages:
        raise ValueError(f"Page range {spec!r} selects no pages (file has {total})")
    return pages


def open_in_explorer(path: Path) -> None:
    """Reveal a file in Explorer/Finder, or open the folder elsewhere."""
    try:
        if IS_WINDOWS:
            subprocess.Popen(["explorer", "/select,", str(path)])
        elif IS_MAC:
            subprocess.Popen(["open", "-R", str(path)])
        else:
            subprocess.Popen(["xdg-open", str(path.parent)])
    except Exception:
        pass


def open_file(path: Path) -> None:
    try:
        if IS_WINDOWS:
            os.startfile(str(path))  # type: ignore[attr-defined]
        elif IS_MAC:
            subprocess.Popen(["open", str(path)])
        else:
            subprocess.Popen(["xdg-open", str(path)])
    except Exception:
        pass


# --------------------------------------------------------------------------
# Conversion options and job items
# --------------------------------------------------------------------------

@dataclass
class Options:
    excel_fit_width: bool = True
    excel_landscape: bool = False
    excel_whole_workbook: bool = True
    add_bookmarks: bool = True
    prefer_libreoffice: bool = False


@dataclass
class Item:
    path: Path
    pages: str = ""          # page range applied to the converted PDF
    converted: Path | None = field(default=None, repr=False)

    @property
    def kind(self) -> str:
        ext = self.path.suffix.lower()
        if ext == ".pdf":
            return "PDF"
        if ext in WORD_EXT:
            return "Word"
        if ext in EXCEL_EXT:
            return "Excel"
        if ext in PPT_EXT:
            return "PowerPoint"
        if ext in IMAGE_EXT:
            return "Image"
        return "Unknown"


class ConversionError(RuntimeError):
    pass


# --------------------------------------------------------------------------
# Converters
# --------------------------------------------------------------------------

def find_libreoffice() -> str | None:
    for name in ("soffice", "libreoffice", "soffice.exe"):
        found = shutil.which(name)
        if found:
            return found
    guesses = [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        "/usr/bin/soffice",
        "/usr/lib/libreoffice/program/soffice",
        "/snap/bin/libreoffice",
    ]
    for guess in guesses:
        if Path(guess).exists():
            return guess
    return None


def convert_with_libreoffice(src: Path, out_dir: Path) -> Path:
    soffice = find_libreoffice()
    if not soffice:
        raise ConversionError(
            "LibreOffice was not found. Install LibreOffice (free) or run this "
            "on a Windows PC that has Microsoft Office."
        )
    # A private profile keeps this from clashing with a LibreOffice window the
    # user already has open.
    with tempfile.TemporaryDirectory(prefix="pdfcombiner-lo-") as profile:
        profile_uri = Path(profile).resolve().as_uri()
        cmd = [
            soffice,
            f"-env:UserInstallation={profile_uri}",
            "--headless",
            "--norestore",
            "--convert-to",
            "pdf:writer_pdf_Export" if src.suffix.lower() in WORD_EXT else "pdf",
            "--outdir",
            str(out_dir),
            str(src),
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
    produced = out_dir / (src.stem + ".pdf")
    if not produced.exists():
        detail = (result.stderr or result.stdout or "").strip()[:400]
        raise ConversionError(f"LibreOffice could not convert {src.name}. {detail}")
    return produced


def _com_dispatch(prog_id: str):
    import win32com.client  # type: ignore

    # DispatchEx starts a private instance so we never disturb a document the
    # user already has open, and never leave their app in a weird state.
    return win32com.client.DispatchEx(prog_id)


def convert_with_word(src: Path, dst: Path, opts: Options) -> Path:
    word = None
    doc = None
    try:
        word = _com_dispatch("Word.Application")
        word.Visible = False
        word.DisplayAlerts = 0
        doc = word.Documents.Open(
            str(src), ReadOnly=True, AddToRecentFiles=False, Visible=False
        )
        try:
            doc.ShowRevisions = False  # export the clean document, not markup
        except Exception:
            pass
        doc.ExportAsFixedFormat(
            OutputFileName=str(dst),
            ExportFormat=WD_EXPORT_PDF,
            OpenAfterExport=False,
            Item=WD_EXPORT_DOCUMENT_CONTENT,
            CreateBookmarks=WD_EXPORT_CREATE_HEADING_BOOKMARKS,
        )
    finally:
        try:
            if doc is not None:
                doc.Close(0)
        except Exception:
            pass
        try:
            if word is not None:
                word.Quit()
        except Exception:
            pass
    if not dst.exists():
        raise ConversionError(f"Word did not produce a PDF for {src.name}")
    return dst


def convert_with_excel(src: Path, dst: Path, opts: Options) -> Path:
    excel = None
    wb = None
    try:
        excel = _com_dispatch("Excel.Application")
        excel.Visible = False
        excel.DisplayAlerts = False
        wb = excel.Workbooks.Open(str(src), ReadOnly=True, UpdateLinks=0)
        if opts.excel_fit_width or opts.excel_landscape:
            for sheet in wb.Worksheets:
                try:
                    if opts.excel_landscape:
                        sheet.PageSetup.Orientation = XL_LANDSCAPE
                    if opts.excel_fit_width:
                        sheet.PageSetup.Zoom = False
                        sheet.PageSetup.FitToPagesWide = 1
                        sheet.PageSetup.FitToPagesTall = False
                except Exception:
                    # Sheets with no printer available or nothing to print
                    continue
        target = wb if opts.excel_whole_workbook else wb.ActiveSheet
        target.ExportAsFixedFormat(XL_TYPE_PDF, str(dst))
    finally:
        try:
            if wb is not None:
                wb.Close(False)
        except Exception:
            pass
        try:
            if excel is not None:
                excel.Quit()
        except Exception:
            pass
    if not dst.exists():
        raise ConversionError(
            f"Excel did not produce a PDF for {src.name}. "
            "Check the workbook has something in a printable range."
        )
    return dst


def convert_with_powerpoint(src: Path, dst: Path, opts: Options) -> Path:
    ppt = None
    pres = None
    try:
        ppt = _com_dispatch("PowerPoint.Application")
        pres = ppt.Presentations.Open(str(src), ReadOnly=True, WithWindow=False)
        pres.ExportAsFixedFormat(str(dst), PP_FIXED_FORMAT_PDF)
    finally:
        try:
            if pres is not None:
                pres.Close()
        except Exception:
            pass
        try:
            if ppt is not None:
                ppt.Quit()
        except Exception:
            pass
    if not dst.exists():
        raise ConversionError(f"PowerPoint did not produce a PDF for {src.name}")
    return dst


def convert_image(src: Path, dst: Path) -> Path:
    try:
        from PIL import Image  # type: ignore
    except ImportError as exc:
        raise ConversionError(
            f"{src.name} is an image; install Pillow to include images "
            "(pip install Pillow)"
        ) from exc
    with Image.open(src) as img:
        if img.mode in ("RGBA", "P", "LA"):
            img = img.convert("RGB")
        img.save(dst, "PDF", resolution=150.0)
    return dst


def office_com_available(kind: str) -> bool:
    if not IS_WINDOWS:
        return False
    try:
        import win32com.client  # noqa: F401  # type: ignore
    except ImportError:
        return False
    prog_id = {"Word": "Word.Application", "Excel": "Excel.Application",
               "PowerPoint": "PowerPoint.Application"}.get(kind)
    if not prog_id:
        return False
    try:
        import winreg

        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, prog_id))
        return True
    except Exception:
        return False


def convert_to_pdf(item: Item, work_dir: Path, opts: Options, log) -> Path:
    """Convert one input file to a PDF inside work_dir. PDFs pass straight through."""
    src = item.path
    if not src.exists():
        raise ConversionError(f"File not found: {src}")

    kind = item.kind
    if kind == "PDF":
        return src

    dst = unique_path(work_dir / (src.stem + ".pdf"))

    if kind == "Image":
        log(f"  converting image {src.name}")
        return convert_image(src, dst)

    use_com = not opts.prefer_libreoffice and office_com_available(kind)
    if use_com:
        log(f"  converting {src.name} with Microsoft {kind}")
        try:
            import pythoncom  # type: ignore

            pythoncom.CoInitialize()
        except Exception:
            pass
        try:
            if kind == "Word":
                return convert_with_word(src, dst, opts)
            if kind == "Excel":
                return convert_with_excel(src, dst, opts)
            return convert_with_powerpoint(src, dst, opts)
        except ConversionError:
            raise
        except Exception as exc:
            log(f"  Microsoft {kind} failed ({exc}); trying LibreOffice")
        finally:
            try:
                import pythoncom  # type: ignore

                pythoncom.CoUninitialize()
            except Exception:
                pass

    log(f"  converting {src.name} with LibreOffice")
    produced = convert_with_libreoffice(src, work_dir)
    if produced != dst and not dst.exists():
        produced = produced.rename(dst)
    return produced


# --------------------------------------------------------------------------
# Merging
# --------------------------------------------------------------------------

def merge_pdfs(entries: list[tuple[Path, str, str]], output: Path,
               add_bookmarks: bool, log) -> Path:
    """entries is a list of (pdf path, page spec, bookmark title)."""
    try:
        from pypdf import PdfReader, PdfWriter
    except ImportError as exc:  # pragma: no cover - guarded at startup
        raise ConversionError(
            "The pypdf library is missing. Install it with: pip install pypdf"
        ) from exc

    writer = PdfWriter()
    for pdf_path, page_spec, title in entries:
        reader = PdfReader(str(pdf_path))
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception:
                pass
            if reader.is_encrypted:
                raise ConversionError(
                    f"{pdf_path.name} is password protected — remove the password "
                    "and try again."
                )
        indexes = parse_pages(page_spec, len(reader.pages))
        start = len(writer.pages)
        for index in indexes:
            writer.add_page(reader.pages[index])
        if add_bookmarks and len(writer.pages) > start:
            try:
                writer.add_outline_item(title, start)
            except Exception:
                pass
        log(f"  added {len(indexes)} page(s) from {title}")

    output.parent.mkdir(parents=True, exist_ok=True)
    with open(output, "wb") as handle:
        writer.write(handle)
    writer.close()
    return output


def run_job(items: list[Item], output: Path, opts: Options, log) -> Path:
    """Convert everything then merge, into `output`. Returns the final path."""
    if not items:
        raise ConversionError("Add at least one file first.")

    work_dir = Path(tempfile.mkdtemp(prefix="pdfcombiner-"))
    try:
        entries: list[tuple[Path, str, str]] = []
        for position, item in enumerate(items, start=1):
            log(f"[{position}/{len(items)}] {item.path.name}")
            pdf_path = convert_to_pdf(item, work_dir, opts, log)
            entries.append((pdf_path, item.pages, item.path.stem))

        log(f"Merging {len(entries)} file(s)…")
        final = merge_pdfs(entries, output, opts.add_bookmarks, log)
        log(f"Saved: {final}")
        return final
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


# --------------------------------------------------------------------------
# Command line
# --------------------------------------------------------------------------

def run_cli(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        prog="pdf_combiner",
        description="Convert Word/Excel/PowerPoint files to PDF and combine them "
                    "in the order given.",
    )
    parser.add_argument("files", nargs="+", help="Input files, in the order you want them")
    parser.add_argument("-o", "--output", default=None,
                        help="Output PDF (default: Combined.pdf on your Desktop)")
    parser.add_argument("--no-bookmarks", action="store_true",
                        help="Do not add a bookmark per source file")
    parser.add_argument("--no-fit-width", action="store_true",
                        help="Do not squeeze Excel sheets to one page wide")
    parser.add_argument("--landscape", action="store_true",
                        help="Force Excel sheets to landscape")
    parser.add_argument("--active-sheet-only", action="store_true",
                        help="Export only the active sheet of each workbook")
    parser.add_argument("--libreoffice", action="store_true",
                        help="Use LibreOffice even if Microsoft Office is installed")
    parser.add_argument("--open", action="store_true", help="Open the PDF when done")
    args = parser.parse_args(argv)

    opts = Options(
        excel_fit_width=not args.no_fit_width,
        excel_landscape=args.landscape,
        excel_whole_workbook=not args.active_sheet_only,
        add_bookmarks=not args.no_bookmarks,
        prefer_libreoffice=args.libreoffice,
    )

    items = [Item(Path(f).expanduser().resolve()) for f in args.files]
    if args.output:
        output = Path(args.output).expanduser()
        if not output.is_absolute():
            output = desktop_dir() / output
    else:
        output = desktop_dir() / "Combined.pdf"
    if output.suffix.lower() != ".pdf":
        output = output.with_suffix(".pdf")
    output = unique_path(output)

    try:
        final = run_job(items, output, opts, lambda msg: print(msg, flush=True))
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    if args.open:
        open_file(final)
    return 0


# --------------------------------------------------------------------------
# Desktop app
# --------------------------------------------------------------------------

def run_gui() -> int:
    import tkinter as tk
    from tkinter import filedialog, messagebox, simpledialog, ttk

    root: tk.Tk
    try:
        from tkinterdnd2 import DND_FILES, TkinterDnD  # type: ignore

        root = TkinterDnD.Tk()
        has_dnd = True
    except Exception:
        root = tk.Tk()
        has_dnd = False

    root.title(APP_NAME)
    root.geometry("940x660")
    root.minsize(820, 560)

    items: list[Item] = []
    log_queue: "queue.Queue[tuple[str, object]]" = queue.Queue()
    busy = tk.BooleanVar(value=False)

    # ---- top: file list ---------------------------------------------------
    outer = ttk.Frame(root, padding=10)
    outer.pack(fill="both", expand=True)

    header = ttk.Label(
        outer,
        text="Add Word, Excel, PowerPoint, image or PDF files, put them in the "
             "order you want, then combine.",
        wraplength=820,
    )
    header.pack(anchor="w", pady=(0, 8))

    list_frame = ttk.Frame(outer)
    list_frame.pack(fill="both", expand=True)

    columns = ("num", "name", "type", "pages", "folder")
    tree = ttk.Treeview(list_frame, columns=columns, show="headings", selectmode="extended")
    tree.heading("num", text="#")
    tree.heading("name", text="File")
    tree.heading("type", text="Type")
    tree.heading("pages", text="Pages")
    tree.heading("folder", text="Folder")
    tree.column("num", width=38, minwidth=38, anchor="center", stretch=False)
    tree.column("name", width=270, minwidth=140)
    tree.column("type", width=86, minwidth=70, anchor="center", stretch=False)
    tree.column("pages", width=64, minwidth=54, anchor="center", stretch=False)
    tree.column("folder", width=200, minwidth=100)
    scroll = ttk.Scrollbar(list_frame, orient="vertical", command=tree.yview)
    tree.configure(yscrollcommand=scroll.set)
    tree.pack(side="left", fill="both", expand=True)
    scroll.pack(side="left", fill="y")

    def refresh(select_indexes: list[int] | None = None) -> None:
        tree.delete(*tree.get_children())
        for position, item in enumerate(items):
            tree.insert(
                "", "end", iid=str(position),
                values=(position + 1, item.path.name, item.kind,
                        item.pages or "all", str(item.path.parent)),
            )
        if select_indexes:
            valid = [str(i) for i in select_indexes if 0 <= i < len(items)]
            if valid:
                tree.selection_set(valid)
                tree.focus(valid[0])
                tree.see(valid[0])

    def selected_indexes() -> list[int]:
        return sorted(int(iid) for iid in tree.selection())

    def add_paths(paths) -> None:
        added = skipped = 0
        for raw in paths:
            path = Path(str(raw)).expanduser()
            if path.is_dir():
                children = sorted(
                    p for p in path.iterdir()
                    if p.suffix.lower() in SUPPORTED_EXT and not p.name.startswith("~$")
                )
                for child in children:
                    items.append(Item(child.resolve()))
                    added += 1
                continue
            if path.suffix.lower() not in SUPPORTED_EXT or path.name.startswith("~$"):
                skipped += 1
                continue
            items.append(Item(path.resolve()))
            added += 1
        refresh(list(range(len(items) - added, len(items))))
        if skipped:
            log(f"Skipped {skipped} unsupported file(s).")

    # ---- list buttons -----------------------------------------------------
    buttons = ttk.Frame(outer)
    buttons.pack(fill="x", pady=(8, 4))

    def choose_files() -> None:
        paths = filedialog.askopenfilenames(
            title="Choose files",
            filetypes=[
                ("All supported", "*.docx *.doc *.docm *.rtf *.odt *.txt *.xlsx *.xls "
                                  "*.xlsm *.xlsb *.csv *.ods *.pptx *.ppt *.odp *.pdf "
                                  "*.png *.jpg *.jpeg *.tif *.tiff"),
                ("Word documents", "*.docx *.doc *.docm *.rtf *.odt"),
                ("Excel workbooks", "*.xlsx *.xls *.xlsm *.xlsb *.csv *.ods"),
                ("PowerPoint", "*.pptx *.ppt *.odp"),
                ("PDF files", "*.pdf"),
                ("All files", "*.*"),
            ],
        )
        if paths:
            add_paths(paths)

    def choose_folder() -> None:
        folder = filedialog.askdirectory(title="Choose a folder of documents")
        if folder:
            add_paths([folder])

    def move(delta: int) -> None:
        chosen = selected_indexes()
        if not chosen:
            return
        order = chosen if delta < 0 else list(reversed(chosen))
        moved: list[int] = []
        for index in order:
            target = index + delta
            if target < 0 or target >= len(items):
                moved.append(index)
                continue
            items[index], items[target] = items[target], items[index]
            moved.append(target)
        refresh(moved)

    def move_to_edge(top: bool) -> None:
        chosen = selected_indexes()
        if not chosen:
            return
        picked = [items[i] for i in chosen]
        rest = [item for i, item in enumerate(items) if i not in chosen]
        items[:] = picked + rest if top else rest + picked
        refresh(list(range(len(picked))) if top
                else list(range(len(rest), len(items))))

    def remove_selected() -> None:
        for index in reversed(selected_indexes()):
            del items[index]
        refresh()

    def clear_all() -> None:
        items.clear()
        refresh()

    def sort_by_name() -> None:
        items.sort(key=lambda i: i.path.name.lower())
        refresh()

    def set_pages() -> None:
        chosen = selected_indexes()
        if not chosen:
            messagebox.showinfo(APP_NAME, "Select a file first.")
            return
        current = items[chosen[0]].pages
        answer = simpledialog.askstring(
            "Page range",
            "Pages to include from this file.\n"
            "Examples:  all    1-3    2,5,9    4-\n"
            "(applies to the file after it is converted to PDF)",
            initialvalue=current, parent=root,
        )
        if answer is None:
            return
        answer = answer.strip()
        if answer.lower() == "all":
            answer = ""
        for index in chosen:
            items[index].pages = answer
        refresh(chosen)

    # Two rows so nothing gets clipped when the window is narrow: what's in the
    # list on top, what order it's in underneath.
    row_one = ttk.Frame(buttons)
    row_one.pack(fill="x")
    row_two = ttk.Frame(buttons)
    row_two.pack(fill="x", pady=(4, 0))

    for parent, group in (
        (row_one, (
            ("Add files…", choose_files),
            ("Add folder…", choose_folder),
            ("Remove", remove_selected),
            ("Clear list", clear_all),
        )),
        (row_two, (
            ("Move up", lambda: move(-1)),
            ("Move down", lambda: move(1)),
            ("To top", lambda: move_to_edge(True)),
            ("To bottom", lambda: move_to_edge(False)),
            ("Sort A–Z", sort_by_name),
            ("Page range…", set_pages),
        )),
    ):
        for text, command in group:
            ttk.Button(parent, text=text, command=command).pack(side="left", padx=(0, 4))

    tree.bind("<Double-1>", lambda _event: set_pages())
    tree.bind("<Delete>", lambda _event: remove_selected())

    # Drag a row up or down inside the list to reorder it.
    drag_from: dict[str, int | None] = {"index": None}

    def on_drag_start(event) -> None:
        row = tree.identify_row(event.y)
        drag_from["index"] = int(row) if row else None

    def on_drag_motion(event) -> None:
        source = drag_from["index"]
        row = tree.identify_row(event.y)
        if source is None or not row:
            return
        target = int(row)
        if target == source:
            return
        items.insert(target, items.pop(source))
        drag_from["index"] = target
        refresh([target])

    tree.bind("<ButtonPress-1>", on_drag_start, add="+")
    tree.bind("<B1-Motion>", on_drag_motion, add="+")

    if has_dnd:
        def on_drop(event):
            try:
                dropped = root.tk.splitlist(event.data)
            except Exception:
                dropped = [event.data]
            add_paths(dropped)
            return event.action

        tree.drop_target_register(DND_FILES)  # type: ignore[attr-defined]
        tree.dnd_bind("<<Drop>>", on_drop)  # type: ignore[attr-defined]
        header.configure(text=header.cget("text") + "  You can also drag files onto the list.")

    # ---- output settings --------------------------------------------------
    settings = ttk.LabelFrame(outer, text="Output", padding=8)
    settings.pack(fill="x", pady=(8, 4))

    out_dir_var = tk.StringVar(value=str(desktop_dir()))
    out_name_var = tk.StringVar(value="Combined.pdf")

    ttk.Label(settings, text="File name").grid(row=0, column=0, sticky="w", padx=(0, 6))
    ttk.Entry(settings, textvariable=out_name_var, width=24).grid(row=0, column=1, sticky="w")
    ttk.Label(settings, text="Save to").grid(row=0, column=2, sticky="w", padx=(16, 6))
    ttk.Entry(settings, textvariable=out_dir_var, width=28).grid(row=0, column=3, sticky="we")

    def browse_out_dir() -> None:
        folder = filedialog.askdirectory(title="Save the combined PDF in…",
                                         initialdir=out_dir_var.get())
        if folder:
            out_dir_var.set(folder)

    ttk.Button(settings, text="Browse…", command=browse_out_dir).grid(row=0, column=4, padx=6)
    ttk.Button(settings, text="Desktop",
               command=lambda: out_dir_var.set(str(desktop_dir()))).grid(row=0, column=5)
    settings.columnconfigure(3, weight=1)

    fit_var = tk.BooleanVar(value=True)
    landscape_var = tk.BooleanVar(value=False)
    workbook_var = tk.BooleanVar(value=True)
    bookmarks_var = tk.BooleanVar(value=True)
    open_var = tk.BooleanVar(value=True)

    opt_frame = ttk.Frame(settings)
    opt_frame.grid(row=1, column=0, columnspan=6, sticky="we", pady=(8, 0))
    checkboxes = (
        ("Fit Excel sheets to one page wide", fit_var),
        ("Excel landscape", landscape_var),
        ("Whole workbook (not just active sheet)", workbook_var),
        ("Bookmark each file", bookmarks_var),
        ("Open PDF when finished", open_var),
    )
    # Grid rather than pack, so a narrow window wraps instead of clipping.
    for position, (text, var) in enumerate(checkboxes):
        ttk.Checkbutton(opt_frame, text=text, variable=var).grid(
            row=position // 3, column=position % 3, sticky="w", padx=(0, 18), pady=1
        )

    # ---- log and actions --------------------------------------------------
    log_box = tk.Text(outer, height=8, wrap="word", state="disabled")
    log_box.pack(fill="both", expand=False, pady=(8, 4))

    def log(message: str) -> None:
        log_queue.put(("log", message))

    def write_log(message: str) -> None:
        log_box.configure(state="normal")
        log_box.insert("end", message + "\n")
        log_box.see("end")
        log_box.configure(state="disabled")

    actions = ttk.Frame(outer)
    actions.pack(fill="x")

    # Sits empty until a job starts, rather than showing a stalled-looking block.
    progress = ttk.Progressbar(actions, mode="determinate", length=200, value=0)
    progress.pack(side="left", padx=(0, 10))

    def start() -> None:
        if busy.get():
            return
        if not items:
            messagebox.showinfo(APP_NAME, "Add some files first.")
            return
        name = out_name_var.get().strip() or "Combined.pdf"
        if not name.lower().endswith(".pdf"):
            name += ".pdf"
        out_dir = Path(out_dir_var.get().strip() or str(desktop_dir())).expanduser()
        try:
            out_dir.mkdir(parents=True, exist_ok=True)
        except Exception as exc:
            messagebox.showerror(APP_NAME, f"Cannot use that folder:\n{exc}")
            return
        output = unique_path(out_dir / name)

        opts = Options(
            excel_fit_width=fit_var.get(),
            excel_landscape=landscape_var.get(),
            excel_whole_workbook=workbook_var.get(),
            add_bookmarks=bookmarks_var.get(),
        )
        snapshot = [Item(i.path, i.pages) for i in items]

        busy.set(True)
        combine_button.configure(state="disabled")
        progress.configure(mode="indeterminate")
        progress.start(12)
        log_box.configure(state="normal")
        log_box.delete("1.0", "end")
        log_box.configure(state="disabled")
        log(f"Combining {len(snapshot)} file(s)…")

        def worker() -> None:
            try:
                final = run_job(snapshot, output, opts, log)
                log_queue.put(("done", final))
            except Exception as exc:
                log_queue.put(("error", exc))

        threading.Thread(target=worker, daemon=True).start()

    combine_button = ttk.Button(actions, text="Convert & Combine", command=start)
    combine_button.pack(side="right")
    ttk.Button(actions, text="Quit", command=root.destroy).pack(side="right", padx=6)

    def finish() -> None:
        busy.set(False)
        progress.stop()
        progress.configure(mode="determinate", value=0)
        combine_button.configure(state="normal")

    def pump() -> None:
        try:
            while True:
                kind, payload = log_queue.get_nowait()
                if kind == "log":
                    write_log(str(payload))
                elif kind == "done":
                    finish()
                    final = payload  # type: ignore[assignment]
                    write_log("Done.")
                    if open_var.get():
                        open_file(final)  # type: ignore[arg-type]
                    else:
                        open_in_explorer(final)  # type: ignore[arg-type]
                    messagebox.showinfo(APP_NAME, f"Saved to:\n{final}")
                elif kind == "error":
                    finish()
                    exc = payload
                    write_log(f"Error: {exc}")
                    if not isinstance(exc, ConversionError):
                        write_log(traceback.format_exc())
                    messagebox.showerror(APP_NAME, str(exc))
        except queue.Empty:
            pass
        root.after(120, pump)

    refresh()
    root.after(120, pump)
    root.mainloop()
    return 0


# --------------------------------------------------------------------------
# Dependency check
# --------------------------------------------------------------------------

def ensure_pypdf(gui: bool) -> bool:
    try:
        import pypdf  # noqa: F401
        return True
    except ImportError:
        pass

    message = (
        "This tool needs the free 'pypdf' library.\n\n"
        "Install it now? (runs: pip install pypdf)"
    )
    install = True
    if gui:
        try:
            import tkinter as tk
            from tkinter import messagebox

            root = tk.Tk()
            root.withdraw()
            install = messagebox.askyesno(APP_NAME, message)
            root.destroy()
        except Exception:
            install = True
    else:
        print(message)

    if not install:
        return False
    packages = ["pypdf"]
    if IS_WINDOWS:
        packages.append("pywin32")
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", *packages])
    except Exception:
        try:
            subprocess.check_call(
                [sys.executable, "-m", "pip", "install", "--user", *packages]
            )
        except Exception as exc:
            text = f"Could not install pypdf automatically:\n{exc}\n\nRun: pip install pypdf"
            if gui:
                try:
                    import tkinter as tk
                    from tkinter import messagebox

                    root = tk.Tk()
                    root.withdraw()
                    messagebox.showerror(APP_NAME, text)
                    root.destroy()
                except Exception:
                    print(text, file=sys.stderr)
            else:
                print(text, file=sys.stderr)
            return False
    return True


def main() -> int:
    gui = len(sys.argv) <= 1
    if not ensure_pypdf(gui):
        return 1
    return run_gui() if gui else run_cli(sys.argv[1:])


if __name__ == "__main__":
    sys.exit(main())
