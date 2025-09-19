# DBMS CSV Query Explorer

A simple, attractive frontend to explore and query `ABR.csv` using in-browser SQL (AlaSQL). No backend required.

## Features
- Loads `ABR.csv` directly in the browser
- SQL editor with sample queries
- Visual query builder (select, where, group by, order, limit)
- Results table with pagination and CSV export
- Dataset metadata and inferred column types

## Quick Start
Serve the folder over HTTP (browsers block local file reads). Easiest is Python's built-in server.

### Using Python 3
```zsh
cd /User/devtyagi/Downloads/DBMS
python3 -m http.server 8000
```
Now open http://localhost:8000 in your browser.

> Note: If you're using a different port, update the URL accordingly.

## Usage Tips
- The table name is `ABR`. Example: `SELECT * FROM ABR LIMIT 20;`
- Query builder can create a starting SQL for you. You can then edit it in the editor.
- Use `LIKE` for substring match: `WHERE column LIKE '%text%'`
- For `IN`, enter comma-separated values in the Where value field.

## Troubleshooting
- If you see "Failed to load ABR.csv", ensure the file exists next to `index.html` and you're serving over HTTP, not opening the file directly.
- Very large CSVs may load slowly in the browser. Consider filtering with a `LIMIT` first.

## Tech
- [Bootstrap 5] for UI
- [PapaParse] for CSV parsing
- [AlaSQL] for client-side SQL

[Bootstrap 5]: https://getbootstrap.com/
[PapaParse]: https://www.papaparse.com/
[AlaSQL]: https://alasql.org/
