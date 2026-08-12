# PDF Combiner

Convert Word, Excel and PowerPoint files to PDF, put them in whatever order you
want, and merge them into one PDF on your Desktop.

Built for making client packs: engagement letter + trial balance + signed
minutes + an existing PDF, all in one file, in the right order.

![The PDF Combiner window](screenshot.png)

---

## Getting it onto your Desktop

1. Download the whole `pdf-tool` folder from this branch.
2. Drop the folder on your Desktop (keep the files together — the launcher
   looks for `pdf_combiner.py` beside itself).
3. Windows: double-click **`PDF Combiner (Windows).bat`**.
   Mac: right-click **`PDF Combiner (Mac).command`** → **Open** (first time only,
   so macOS allows it), then double-click it after that.

The launcher checks for the two small libraries it needs and installs them the
first time. If Python isn't on the PC it tells you where to get it — during the
Windows install, tick **"Add python.exe to PATH"** on the first screen.

Want it one click from the Desktop? Right-click the `.bat` file →
**Send to → Desktop (create shortcut)**.

---

## Using it

1. **Add files…** (or **Add folder…** to pull in everything in a folder). You
   can also drag files straight onto the list.
2. Put them in order — **Move up / Move down / To top / To bottom / Sort A–Z**,
   or just drag a row up and down the list.
3. Set the **File name**, and leave **Save to** as your Desktop.
4. **Convert & Combine.**

The finished PDF opens automatically and the numbered column always shows the
final page order.

### Handy details

- **Page range** — select a file, click **Page range…** (or double-click the
  row) and enter `1-3`, `2,5,9`, `4-` or `all`. Useful for taking just the
  signature page out of a long document. The range applies to the file *after*
  it becomes a PDF.
- **Bookmark each file** — the merged PDF gets a bookmark per source document,
  so you can jump around it in Acrobat. On by default.
- **Fit Excel sheets to one page wide** — stops a wide trial balance splitting
  across two pages. On by default.
- **Whole workbook** — exports every sheet in the workbook. Turn it off to
  export only the sheet that was active when the file was last saved.
- **Excel landscape** — forces landscape on every sheet in the workbook.
- Nothing is ever overwritten. If `Client Pack.pdf` already exists on your
  Desktop you get `Client Pack (2).pdf`.
- Your original files are never modified, and they're opened read-only, so this
  is safe to run over files sitting in a client folder.

### What it accepts

| Type | Extensions |
| --- | --- |
| Word | `.docx` `.doc` `.docm` `.rtf` `.odt` `.txt` |
| Excel | `.xlsx` `.xls` `.xlsm` `.xlsb` `.csv` `.ods` |
| PowerPoint | `.pptx` `.ppt` `.odp` |
| PDF | `.pdf` (passed straight through) |
| Images | `.png` `.jpg` `.tif` … (needs the optional Pillow library) |

---

## How the conversion is done

- **On Windows with Microsoft Office installed**, it drives Word/Excel/PowerPoint
  directly. This gives the best fidelity — your fonts, headers, page setup and
  print areas come out exactly as they print. It uses a private, hidden instance
  of each app, so it won't disturb documents you already have open, and it
  exports the clean document rather than tracked-changes markup.
- **Otherwise** it falls back to [LibreOffice](https://www.libreoffice.org/)
  in headless mode, which is free and works on Mac, Windows and Linux.

Only one of the two needs to be installed. If neither is, the tool says so
rather than failing quietly.

---

## Command line

Handy if you build the same pack every month:

```bash
python pdf_combiner.py "Cover Letter.docx" "Trial Balance.xlsx" "Signed Minutes.pdf" -o "Client Pack.pdf"
```

Files are combined in the order you list them. Output goes to your Desktop
unless you give a full path.

| Option | Effect |
| --- | --- |
| `-o`, `--output` | Output file (default: `Combined.pdf` on your Desktop) |
| `--open` | Open the PDF when it's finished |
| `--no-bookmarks` | Don't add a bookmark per source file |
| `--no-fit-width` | Leave Excel page setup alone |
| `--landscape` | Force Excel sheets to landscape |
| `--active-sheet-only` | Export only the active sheet of each workbook |
| `--libreoffice` | Use LibreOffice even if Microsoft Office is installed |

---

## If something goes wrong

| Message | What to do |
| --- | --- |
| "Python is not installed on this PC" | Install from python.org and tick **Add python.exe to PATH** |
| "LibreOffice was not found" | You're not on Windows-with-Office, so install LibreOffice (free) |
| "… is password protected" | Remove the password from that PDF first |
| Excel file produces nothing | The workbook has no printable content — check the print area |
| A `~$` file appears in a folder | That's a Word/Excel lock file; the tool skips those automatically |

The log box at the bottom of the window shows exactly which file it's on, which
makes it easy to see which document is the problem.
