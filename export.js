// Booklet exports: TOP Sheet PDF, PR Booklet Summary PDF and XLSX. Libraries are bundled in ./vendor and load on demand (cached for offline use).
import { flatten, money, round2, itemColor, categoryGroups, withMarks, markLabel } from "./logic.js";

// Last column of the booklet log: payment text for online / split receipts; cash receipts show their remark instead. A split PR's remark is a second line.
const isSplitEntry = e => Array.isArray(e.payments) && e.payments.length > 0;
const cashLike = r => !r.mop || r.mop === "Cash";
const isOthers = r => !!r.entry && r.entry.mop === "Others";
function mopCell(r) {
    if (!r.first) return "";
    if (cashLike(r)) return r.remarks ? `Note: ${r.remarks}` : "";
    if (isOthers(r)) return r.remarks ? `OTHERS\nNote: ${r.remarks}` : "OTHERS"; // the reason is a second line
    return r.remarks ? `${r.mop}\nNote: ${r.remarks}` : r.mop;
}
// Receipt rows plus a row for every void / not-used PR number of the booklet, in PR order (s.void / s.unused come from markSummary).
function bookletRows(s, bookEntries) {
    const marks = [...(s.void || []).map(pr => ({ pr, status: "void" })), ...(s.unused || []).map(pr => ({ pr, status: "unused" }))];
    return withMarks(flatten(bookEntries), marks, {});
}
const markNote = status => status === "void" ? "Cancelled sheet, no sale" : "";
// Table cells of a mark row: PR number, the VOID / NOT USED tag in the buyer column and the note in the items column.
const markCells = r => ["", r.pr, markLabel(r.status), markNote(r.status), "", "", "", "", ""];

const LIBS = {
    jspdf: "./vendor/jspdf.umd.min.js",
    autotable: "./vendor/jspdf.plugin.autotable.min.js",
    exceljs: "./vendor/exceljs.min.js",
};
const loaded = {};
function loadScript(url) {
    return loaded[url] || (loaded[url] = new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = url; s.onload = res; s.onerror = () => { delete loaded[url]; rej(new Error("Could not load " + url)); };
        document.head.appendChild(s);
    }));
}
async function pdfDoc() {
    await loadScript(LIBS.jspdf);
    await loadScript(LIBS.autotable);
    return new window.jspdf.jsPDF({ unit: "pt", format: "letter" });
}

const qtyText = n => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const mdy = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${Number(m)}/${Number(d)}/${y}`; };
// Date of the last check when every receipt of the booklet is checked, else empty (shown next to Checked By).
export function verifiedOn(bookEntries) {
    const list = bookEntries || [];
    if (!list.length || !list.every(e => e.checkedAt)) return "";
    const d = new Date(Math.max(...list.map(e => Number(e.checkedAt))));
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}
const fileBase = s => `${s.firstPr}-${s.lastPr}`;

function save(doc, name) { doc.save(name); }

const HEAD_STYLE = { fillColor: [235, 235, 235], textColor: 0, fontStyle: "bold", lineColor: 0, lineWidth: 0.5 };
// Everything inside the bordered tables (header, body, footer) is centered horizontally and vertically in its cell.
const centerHead = d => { d.cell.styles.halign = "center"; d.cell.styles.valign = "middle"; };
// Item names are printed in the color of their book cover.
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function colorItem(d, col) {
    if (d.section !== "body" || d.column.index !== col) return;
    const c = itemColor(d.cell.raw);
    if (c) { d.cell.styles.textColor = hexRgb(c); d.cell.styles.fontStyle = "bold"; }
}
const BODY_STYLE = { textColor: 0, lineColor: 0, lineWidth: 0.5, fontSize: 10 };

// Top sheet (same layout as the TOP finance report): PR range and date, then CASH and ONLINE PAYMENT item tallies
// grouped by category (green bars), all on one page. The font shrinks as needed to keep it to one page.
const BAND = [155, 194, 230], GREEN = [146, 208, 80], YELLOW = [255, 255, 0], ORANGE = [248, 203, 173]; // ORANGE = split payment rows
const dashDate = s => String(s).replace(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g, (_, m, d, y) => `${m.padStart(2, "0")}-${d.padStart(2, "0")}-${y}`);

function topSheetRows(s) {
    const rows = [], kinds = [];
    const add = (cells, kind) => { rows.push(cells); kinds.push(kind); };
    [["CASH", s.cash], ["ONLINE PAYMENT", s.online], ...(s.others && s.others.rows.length ? [["OTHERS", s.others]] : [])].forEach(([label, sec], i) => {
        if (i) add(["", "", "", ""], "gap");
        add([label, "", "", ""], "band");
        add(["ITEM NAME", "QTY", "Selling Price", "Total"], "head");
        categoryGroups(sec).forEach(g => {
            add([g.name, "", "", ""], "cat");
            g.rows.forEach(r => add([r.label || r.desc, qtyText(r.qty), money(r.price), money(r.total)], r.split ? "split" : "item"));
            add(["", "", "", ""], "gap");
        });
        add(["TOTAL", "", "", money(sec.total)], "total");
        if (label === "ONLINE PAYMENT") (s.channels || []).forEach(c => add([`   ${c.channel}`, "", "", money(c.total)], "chan")); // online total per channel
    });
    return { rows, kinds };
}

function drawTopSheet(doc, s) {
    const { rows, kinds } = topSheetRows(s);
    const left = 40, widths = [215, 50, 90, 75], top = 66, avail = 792 - 30 - top;
    // Largest font (10 down to 6) whose rows all fit on the page.
    let size = 10;
    const rowH = z => z * 1.15 + 2 * Math.max(1.2, z * 0.2);
    while (size > 6 && rows.length * rowH(size) > avail) size -= 0.5;
    const pad = Math.max(1.2, size * 0.2);
    doc.setFont("helvetica", "bold").setFontSize(12);
    doc.setFillColor(...YELLOW).rect(left, 33, 215, 17, "F");
    doc.setTextColor(0).text(`PR No.: ${s.firstPr}-${s.lastPr}`, left + 3, 46);
    doc.text(`Date: ${dashDate(s.dateRange)}`, left + widths[0] + widths[1] + 4, 46);
    doc.autoTable({
        startY: top, margin: { left, right: 612 - left - widths.reduce((a, b) => a + b, 0) }, theme: "grid", body: rows,
        styles: { ...BODY_STYLE, fontSize: size, cellPadding: { top: pad, bottom: pad, left: 2, right: 3 } },
        columnStyles: widths.reduce((o, w, i) => (o[i] = { cellWidth: w, halign: i ? "right" : "left" }, o), {}),
        rowPageBreak: "avoid",
        didParseCell: d => {
            const k = kinds[d.row.index];
            if (d.section !== "body") return;
            if (k === "band") { d.cell.styles.fillColor = BAND; d.cell.styles.fontStyle = "bold"; d.cell.styles.halign = "left"; }
            if (k === "head") { d.cell.styles.fillColor = BAND; d.cell.styles.fontStyle = "bold"; d.cell.styles.halign = d.column.index ? "center" : "left"; }
            if (k === "cat") { d.cell.styles.fillColor = GREEN; d.cell.styles.fontStyle = "bold"; d.cell.styles.halign = "left"; }
            if (k === "total") d.cell.styles.fontStyle = "bold";
            if (k === "split") d.cell.styles.fillColor = ORANGE;
            if (k === "chan") d.cell.styles.fontStyle = "italic";
            if (k === "gap" && d.row.index > 0 && kinds[d.row.index + 1] === "band") { d.cell.styles.lineWidth = 0; d.cell.styles.fillColor = false; } // space between CASH and ONLINE PAYMENT
        },
        didDrawCell: d => { // underline the column titles
            if (d.section !== "body" || kinds[d.row.index] !== "head") return;
            const w = doc.setFont("helvetica", "bold").setFontSize(size).getTextWidth(String(d.cell.raw));
            const x = d.column.index ? d.cell.x + (d.cell.width - w) / 2 : d.cell.x + 2;
            const y = d.cell.y + d.cell.height - pad - 0.5;
            doc.setLineWidth(0.5).line(x, y, x + w, y);
        },
    });
}

// One PDF (letter size): the TOP sheet (one page), then the booklet summary (logs).
export async function buildBookletPdf(s, bookEntries, counts, preparedBy) {
    const doc = await pdfDoc();
    drawTopSheet(doc, s);
    doc.addPage();
    drawBookletSummary(doc, s, bookEntries, counts, preparedBy);
    return doc;
}

export async function downloadBookletPdf(s, bookEntries, counts, preparedBy) {
    save(await buildBookletPdf(s, bookEntries, counts, preparedBy), `${fileBase(s)} PR Booklet.pdf`);
}

// Prints the PDF (same pages as the download) through a hidden frame, so the printout matches the PDF exactly.
export async function printBookletPdf(s, bookEntries, counts, preparedBy) {
    const doc = await buildBookletPdf(s, bookEntries, counts, preparedBy);
    const url = URL.createObjectURL(new Blob([doc.output("arraybuffer")], { type: "application/pdf" }));
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    frame.onload = () => {
        try { frame.contentWindow.focus(); frame.contentWindow.print(); }
        catch { window.open(url, "_blank"); } // browser would not print inside a frame: open it so Ctrl+P works
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60 * 1000);
    };
    frame.src = url;
    document.body.appendChild(frame);
}

// Opens the PDF in a new browser tab (no download). `win` is a tab opened on the click, so popup blockers allow it.
export async function viewBookletPdf(s, bookEntries, counts, preparedBy, win) {
    const doc = await buildBookletPdf(s, bookEntries, counts, preparedBy);
    const blob = new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    if (win && !win.closed) win.location.href = url; else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
}

// Booklet summary: every receipt row, cash/online totals, cash count and signature lines.
function drawBookletSummary(doc, s, bookEntries, counts, preparedBy) {
    const rows = bookletRows(s, bookEntries);
    const online = rows.map(r => !r.mark && !!r.mop && r.mop.trim().toLowerCase() !== "cash");
    const body = rows.map(r => {
        if (r.mark) return markCells(r);
        const mop = mopCell(r);
        return [r.first ? mdy(r.entry.date) : "", r.first ? r.pr : "", r.first ? r.buyer : "", r.desc, qtyText(r.qty), money(r.price), money(r.total), money(r.grand), mop];
    });
    doc.autoTable({
        startY: 30, margin: { left: 30, right: 30 }, theme: "grid", body,
        head: [["DATE", "PR NUMBER", "BUYER", "SOLD ITEMS", "QTY", "UNIT PRICE", "TOTAL", "GRAND TOTAL", ""]],
        headStyles: { ...HEAD_STYLE, halign: "center" }, styles: { ...BODY_STYLE, fontSize: 8, cellPadding: 2 },
        columnStyles: { 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" } },
        rowPageBreak: "avoid",
        // Invoice / online payment receipts (every item row of the receipt) are highlighted blue.
        didParseCell: d => {
            centerHead(d);
            if (d.section === "body" && rows[d.row.index].mark) { d.cell.styles.fontStyle = "italic"; d.cell.styles.textColor = [90, 100, 115]; d.cell.styles.fillColor = [240, 240, 240]; return; }
            colorItem(d, 3);
            if (d.section === "body" && online[d.row.index]) d.cell.styles.fillColor = [189, 215, 255];
            if (d.section === "body" && d.column.index === 8 && rows[d.row.index].first && rows[d.row.index].remarks && !online[d.row.index]) d.cell.styles.fontStyle = "italic"; // cash remark
        },
    });
    // "NOTHING FOLLOWS" sits right under the last row, with Cash Sales / Online Payment / Total Sales right after it.
    // Only the cash count and signatures move to the next page when they do not fit.
    let y = doc.lastAutoTable.finalY + 14;
    if (y > 770) { doc.addPage(); y = 40; }
    doc.setFont("helvetica", "bold").setFontSize(10);
    doc.text("*** NOTHING FOLLOWS ***", 306, y, { align: "center" });
    y += 22;
    // Cash count breakdown: always printed; counts and amounts stay blank when nothing was counted.
    const counted = counts.filter(c => c.count > 0);
    // Left column: totals, VOID / NOT USED notes and the signature lines. Right column: the cash count. Everything stays on one page
    // (the signatures sit under the totals, in the free space beside the cash count); it moves to a new page only if it does not fit.
    const notes = [s.voidText ? `VOID: ${s.voidText}` : ""].filter(Boolean);
    doc.setFont("helvetica", "normal").setFontSize(9);
    const noteLines = notes.flatMap(n => doc.splitTextToSize(n, 280));
    const chans = s.channels || [];
    const leftNeed = 60 + chans.length * 14 + 24 + noteLines.length * 11 + 32 + 84 + 10;
    if (y + Math.max(80, ((counted.length || counts.length) + 2) * 17, leftNeed) > 780) { doc.addPage(); y = 40; }
    const hasOth = !!(s.others && s.others.rows.length);
    const sales = round2(s.cash.total + s.online.total + (hasOth ? s.others.total : 0));
    const topY = y;
    doc.autoTable({
        startY: topY, margin: { left: 30, right: 330 }, theme: "plain", styles: { fontSize: 10, fontStyle: "bold", textColor: 0 },
        body: [["Cash Sales", money(s.cash.total)], ["Online Payment", money(s.online.total)],
            ...chans.map(c => [{ content: `    ${c.channel}`, styles: { fontStyle: "italic", fontSize: 9 } }, { content: money(c.total), styles: { fontStyle: "italic", fontSize: 9 } }]),
            ...(hasOth ? [["Others", money(s.others.total)]] : []),
            ["Total Sales", money(sales)]],
        columnStyles: { 1: { halign: "right" } },
    });
    const totalsEnd = doc.lastAutoTable.finalY;
    doc.autoTable({
        startY: topY, margin: { left: 330, right: 30 }, theme: "grid", styles: { ...BODY_STYLE, fontSize: 9, cellPadding: 2 },
        head: [["Cash Count", "Count", "Amount"]],
        // Only the denominations that were actually counted; if nothing was counted, the blank list is kept.
        body: (counted.length ? counted : counts).map(c => [`${money(c.value)} ${c.kind || ""}`.trim(), c.count > 0 ? c.count : "", c.count > 0 ? money(c.amount) : ""]),
        foot: [[{ content: "TOTAL COUNTED", colSpan: 2 }, counted.length ? money(round2(counted.reduce((t, c) => t + c.amount, 0))) : ""]],
        headStyles: { ...HEAD_STYLE, halign: "center" }, footStyles: HEAD_STYLE, columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
        didParseCell: centerHead,
    });
    y = totalsEnd + 24;
    doc.setFont("helvetica", "normal").setFontSize(9);
    noteLines.forEach(n => { doc.text(n, 30, y); y += 11; });
    y += 32; // blank space above Prepared By
    doc.setFontSize(10);
    doc.text(`Prepared By: ${preparedBy || ""}`, 30, y);
    doc.text("Checked By:", 30, y + 42);   // room between lines for signatures
    const vOn = verifiedOn(bookEntries);
    if (vOn) doc.text(`Verified on: ${vOn}`, 200, y + 42);
    doc.text("Received By:", 30, y + 84);
}

// ---- XLSX: same pages as the PDF (TOP Sheet, PR Booklet), with the same look ----
const THIN = { style: "thin", color: { argb: "FF000000" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const GREY = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEBEBEB" } };
const BLUE = { type: "pattern", pattern: "solid", fgColor: { argb: "FFBDD7FF" } };
const CENTER = { horizontal: "center", vertical: "middle", wrapText: true };
const NUM = "#,##0.00";
const QTY = "#,##0.##";

// Styles one table cell: bordered and centered; `head` adds the grey bold header look.
function styleCell(cell, { head = false, fill = null, fmt = null } = {}) {
    cell.border = BORDER;
    cell.alignment = CENTER;
    if (head) { cell.font = { bold: true }; cell.fill = GREY; }
    if (fill) cell.fill = fill;
    if (fmt) cell.numFmt = fmt;
}

// Writes one bordered table at (row, col): header, body rows, optional footer. Returns the next free row.
function writeTable(ws, row, col, head, body, foot, fmts = [], fills = []) {
    const put = (r, values, opts) => values.forEach((v, i) => {
        const c = ws.getCell(r, col + i);
        c.value = v;
        styleCell(c, { ...opts, fmt: opts.head || opts.foot ? (opts.foot && typeof v === "number" ? NUM : null) : fmts[i] });
        if (opts.foot) { c.font = { bold: true }; c.fill = GREY; }
    });
    put(row, head, { head: true });
    body.forEach((vals, i) => put(row + 1 + i, vals, { fill: fills[i] || null }));
    let end = row + body.length;
    if (foot) {
        end += 1;
        put(end, foot.values, { foot: true });
        if (foot.span > 1) ws.mergeCells(end, col, end, col + foot.span - 1);
    }
    return end + 1;
}

// Item name in the color of its book cover (bold), same as on screen and in the PDF.
function colorItemCell(cell, desc) {
    const c = itemColor(desc);
    if (c) cell.font = { bold: true, color: { argb: "FF" + c.slice(1).toUpperCase() } };
}

function cashCountRows(counts) {
    const counted = counts.filter(c => c.count > 0);
    return {
        counted,
        body: (counted.length ? counted : counts).map(c => [`${money(c.value)} ${c.kind || ""}`.trim(), c.count > 0 ? c.count : "", c.count > 0 ? c.amount : ""]),
        total: counted.length ? round2(counted.reduce((t, c) => t + c.amount, 0)) : "",
    };
}

// Builds the workbook with an ExcelJS constructor (kept separate from the download so it can be tested).
export function buildSummaryWorkbook(ExcelJS, s, bookEntries, counts, preparedBy) {
    const wb = new ExcelJS.Workbook();
    const letter = { paperSize: 1, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

    // ---- Sheet 1: TOP Sheet (same layout as the PDF: PR range, CASH and ONLINE PAYMENT items by category) ----
    const top = wb.addWorksheet("TOP Sheet", { pageSetup: { paperSize: 1, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
    top.columns = [{ width: 44 }, { width: 10 }, { width: 16 }, { width: 14 }];
    const argb = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: "FF" + c.map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase() } });
    const bandFill = argb(BAND), greenFill = argb(GREEN);
    top.getCell("A1").value = `PR No.: ${s.firstPr}-${s.lastPr}`;
    top.getCell("A1").fill = argb(YELLOW);
    top.getCell("C1").value = `Date: ${dashDate(s.dateRange)}`;
    top.getCell("A1").font = top.getCell("C1").font = { bold: true, size: 12 };
    const { rows: tRows, kinds } = topSheetRows(s);
    let r = 3, bandNo = 0;
    const secList = [s.cash, s.online, s.others];
    tRows.forEach((cells, i) => {
        const k = kinds[i];
        if (k === "gap" && kinds[i + 1] === "band") { r += 1; return; } // space between the sections
        if (k === "band") bandNo += 1;
        const sec = secList[Math.max(0, bandNo - 1)];
        const rawRow = k === "item" ? sec.rows.find(x => !x.split && (x.label || x.desc) === cells[0] && money(x.price) === cells[2]) : k === "split" ? sec.rows.find(x => x.split && x.desc === cells[0]) : null;
        const chanRow = k === "chan" ? (s.channels || []).find(x => `   ${x.channel}` === cells[0]) : null;
        const vals = rawRow ? [rawRow.label || rawRow.desc, rawRow.qty, rawRow.price, rawRow.total] : k === "total" ? ["TOTAL", "", "", sec.total] : chanRow ? [cells[0], "", "", chanRow.total] : cells;
        vals.forEach((v, j) => {
            const c = top.getCell(r, 1 + j);
            c.value = v === "" ? null : v;
            c.border = BORDER;
            c.alignment = { horizontal: k === "head" && j ? "center" : j ? "right" : "left", vertical: "middle" };
            if ((k === "item" || k === "split") && j) c.numFmt = j === 1 ? QTY : NUM;
            if (k === "split") c.fill = argb(ORANGE);
            if ((k === "total" || k === "chan") && j === 3) c.numFmt = NUM;
            if (k === "chan") c.font = { italic: true };
            if (k === "band" || k === "head") { c.fill = bandFill; c.font = { bold: true, underline: k === "head" }; }
            if (k === "cat") { c.fill = greenFill; c.font = { bold: true }; }
            if (k === "total") c.font = { bold: true };
        });
        if (rawRow && rawRow.label) { top.getCell(r, 1).alignment = { horizontal: "left", vertical: "middle", wrapText: true }; top.getRow(r).height = Math.max(15, Math.ceil(rawRow.label.length / 42) * 15); } // a long note wraps inside the item cell
        if (k === "band") top.mergeCells(r, 1, r, 4);
        r += 1;
    });
    // ---- Sheet 2: PR Booklet ----
    const bk = wb.addWorksheet("PR Booklet", { pageSetup: letter });
    bk.columns = [{ width: 12 }, { width: 12 }, { width: 16 }, { width: 24 }, { width: 8 }, { width: 13 }, { width: 13 }, { width: 14 }, { width: 40 }];
    const rows = bookletRows(s, bookEntries);
    const body = rows.map(x => x.mark ? markCells(x) : [x.first ? mdy(x.entry.date) : "", x.first ? x.pr : "", x.first ? x.buyer : "", x.desc, x.qty, x.price, x.total, x.grand,
        mopCell(x)]);
    // Invoice / online payment receipts are highlighted blue, on every item row of the receipt.
    const fills = rows.map(x => x.mark ? GREY : (!!x.mop && x.mop.trim().toLowerCase() !== "cash") ? BLUE : null);
    r = writeTable(bk, 1, 1, ["DATE", "PR NUMBER", "BUYER", "SOLD ITEMS", "QTY", "UNIT PRICE", "TOTAL", "GRAND TOTAL", ""], body, null,
        [null, null, null, null, QTY, NUM, NUM, NUM, null], fills);
    rows.forEach((x, i) => {
        if (x.mark) return;
        colorItemCell(bk.getCell(2 + i, 4), x.desc);
        if (x.first && x.remarks) { const c = bk.getCell(2 + i, 9); if (cashLike(x)) c.font = { italic: true }; c.alignment = { ...(c.alignment || {}), wrapText: true, vertical: "middle" }; } // remark (cash: italic; split: second line)
    });
    bk.getCell(r, 1).value = "*** NOTHING FOLLOWS ***";
    bk.mergeCells(r, 1, r, 9);
    bk.getCell(r, 1).font = { bold: true };
    bk.getCell(r, 1).alignment = { horizontal: "center" };
    r += 2;

    // Totals on the left, cash count on the right (same side-by-side layout as the PDF).
    const hasOth = !!(s.others && s.others.rows.length);
    const sales = round2(s.cash.total + s.online.total + (hasOth ? s.others.total : 0));
    const totalLines = [["Cash Sales", s.cash.total], ["Online Payment", s.online.total],
        ...(s.channels || []).map(c => [`    ${c.channel}`, c.total, true]), ...(hasOth ? [["Others", s.others.total]] : []), ["Total Sales", sales]];
    totalLines.forEach(([label, amount, sub], i) => {
        const lc = bk.getCell(r + i, 1), ac = bk.getCell(r + i, 4);
        lc.value = label; ac.value = amount;
        bk.mergeCells(r + i, 1, r + i, 3);
        lc.font = ac.font = sub ? { italic: true } : { bold: true };
        lc.alignment = { horizontal: "left" };
        ac.alignment = { horizontal: "right" };
        ac.numFmt = NUM;
    });
    const cc = cashCountRows(counts);
    const ccEnd = writeTable(bk, r, 6, ["Cash Count", "Count", "Amount"], cc.body, { values: ["TOTAL COUNTED", "", cc.total], span: 2 }, [null, "#,##0", NUM]);
    r = Math.max(r + totalLines.length, ccEnd) + 1;

    [s.voidText ? `VOID: ${s.voidText}` : ""].filter(Boolean)
        .forEach(n => { bk.getCell(r, 1).value = n; r += 1; });
    r += 1;
    bk.getCell(r, 1).value = `Prepared By: ${preparedBy || ""}`;
    bk.getCell(r + 3, 1).value = "Checked By:";
    if (verifiedOn(bookEntries)) bk.getCell(r + 3, 4).value = `Verified on: ${verifiedOn(bookEntries)}`;
    bk.getCell(r + 6, 1).value = "Received By:";
    return wb;
}

export async function downloadSummaryXlsx(s, bookEntries, counts, preparedBy) {
    await loadScript(LIBS.exceljs);
    const wb = buildSummaryWorkbook(window.ExcelJS, s, bookEntries, counts, preparedBy);
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${fileBase(s)} PR Booklet.xlsx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
}
// ---- Consolidated XLSX: several booklets in one workbook (Summary, All Receipts, Item Totals) ----
// `booklets` = [{ s, bookEntries }]; s = bookletSummary(bookEntries) + markSummary(marks, start). firstPr / lastPr are the PR numbers actually encoded.
const YELLOW_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
const BAND_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF9BC2E6" } };
const GREEN_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF92D050" } };
const rangeText = s => `${s.firstPr}-${s.lastPr}`;
const sortedBooklets = booklets => [...booklets].sort((a, b) => a.s.firstPr - b.s.firstPr);
const sectionTotal = (s, key) => (s[key] && s[key].total) || 0;

// Item totals across all booklets: one row per item + price with cash / online / others qty and amount.
// A split-payment row only carries the amount that was paid in that section, so its quantity is that amount / price.
export function consolidatedItems(booklets) {
    const kinds = ["cash", "online", "others"];
    const map = new Map();
    for (const { s } of booklets) for (const kind of kinds) for (const r of (s[kind] && s[kind].rows) || []) {
        const desc = r.baseDesc || r.desc, key = desc + "\u0000" + r.price;
        const cur = map.get(key) || { desc, price: r.price, cash: { qty: 0, total: 0 }, online: { qty: 0, total: 0 }, others: { qty: 0, total: 0 } };
        cur[kind].qty = round2(cur[kind].qty + (r.split && r.price ? r.total / r.price : r.qty));
        cur[kind].total = round2(cur[kind].total + r.total);
        map.set(key, cur);
    }
    return categoryGroups({ rows: [...map.values()] });
}

export function buildConsolidatedWorkbook(ExcelJS, booklets) {
    const list = sortedBooklets(booklets);
    const wb = new ExcelJS.Workbook();
    const hasOthers = list.some(b => sectionTotal(b.s, "others") > 0);
    const portrait = { paperSize: 1, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    const landscape = { ...portrait, orientation: "landscape" };

    // ---- Sheet 1: Summary (one row per booklet) ----
    const sm = wb.addWorksheet("Summary", { pageSetup: portrait });
    const head = ["PR NUMBER:", "DATE:", "CASH AMOUNT:", "ONLINE:", ...(hasOthers ? ["OTHERS:"] : []), "TOTAL SALES:", "RECEIPTS:", "VOID:", "NOT USED:"];
    sm.columns = head.map((h, i) => ({ width: i === 0 ? 18 : i === 1 ? 24 : 15 }));
    head.forEach((h, i) => { const c = sm.getCell(1, 1 + i); c.value = h; styleCell(c); c.font = { bold: true, size: 12 }; c.fill = YELLOW_FILL; });
    const numCols = [];
    list.forEach(({ s, bookEntries }, i) => {
        const r = 2 + i;
        const vals = [rangeText(s), s.dateRange || "", sectionTotal(s, "cash"), sectionTotal(s, "online"), ...(hasOthers ? [sectionTotal(s, "others")] : []), null, bookEntries.length, s.void.length, s.unused.length];
        const salesCol = 5 + (hasOthers ? 1 : 0);
        vals.forEach((v, j) => {
            const c = sm.getCell(r, 1 + j);
            c.value = v;
            styleCell(c);
            if (j >= 2 && j < salesCol - 1) c.numFmt = NUM; // cash / online / others
        });
        const sc = sm.getCell(r, salesCol);
        const letters = ["C", "D", ...(hasOthers ? ["E"] : [])];
        const total = round2(sectionTotal(s, "cash") + sectionTotal(s, "online") + sectionTotal(s, "others"));
        sc.value = { formula: letters.map(l => `${l}${r}`).join("+"), result: total };
        sc.numFmt = NUM; sc.font = { bold: true };
    });
    const last = 1 + list.length, foot = last + 1;
    const col = n => String.fromCharCode(64 + n);
    const salesCol = 5 + (hasOthers ? 1 : 0);
    const sums = [3, 4, ...(hasOthers ? [5] : []), salesCol, salesCol + 1, salesCol + 2, salesCol + 3];
    const resultOf = n => {
        if (n === 3) return round2(list.reduce((t, b) => t + sectionTotal(b.s, "cash"), 0));
        if (n === 4) return round2(list.reduce((t, b) => t + sectionTotal(b.s, "online"), 0));
        if (hasOthers && n === 5) return round2(list.reduce((t, b) => t + sectionTotal(b.s, "others"), 0));
        if (n === salesCol) return round2(list.reduce((t, b) => t + sectionTotal(b.s, "cash") + sectionTotal(b.s, "online") + sectionTotal(b.s, "others"), 0));
        if (n === salesCol + 1) return list.reduce((t, b) => t + b.bookEntries.length, 0);
        if (n === salesCol + 2) return list.reduce((t, b) => t + b.s.void.length, 0);
        return list.reduce((t, b) => t + b.s.unused.length, 0);
    };
    for (let n = 1; n <= head.length; n++) {
        const c = sm.getCell(foot, n);
        styleCell(c); c.font = { bold: true, size: 12 }; c.fill = YELLOW_FILL;
        if (n === 1) c.value = "TOTAL:";
        if (sums.includes(n)) { c.value = list.length ? { formula: `SUM(${col(n)}2:${col(n)}${last})`, result: resultOf(n) } : 0; if (n <= salesCol) c.numFmt = NUM; }
    }
    sm.views = [{ state: "frozen", ySplit: 1 }];

    // ---- Sheet 2: All Receipts (every receipt row of every booklet) ----
    const ar = wb.addWorksheet("All Receipts", { pageSetup: landscape });
    ar.columns = [{ width: 14 }, { width: 12 }, { width: 12 }, { width: 22 }, { width: 28 }, { width: 8 }, { width: 13 }, { width: 13 }, { width: 14 }, { width: 38 }];
    const body = [], fills = [], descCells = [];
    list.forEach(({ s, bookEntries }) => {
        bookletRows(s, bookEntries).forEach(x => {
            const cells = x.mark ? markCells(x) : [x.first ? mdy(x.entry.date) : "", x.first ? x.pr : "", x.first ? x.buyer : "", x.desc, x.qty, x.price, x.total, x.grand, mopCell(x)];
            body.push([rangeText(s), ...cells]);
            fills.push(x.mark ? GREY : (!!x.mop && x.mop.trim().toLowerCase() !== "cash") ? BLUE : null);
            descCells.push(x.mark ? null : x.desc);
        });
    });
    writeTable(ar, 1, 1, ["BOOKLET", "DATE", "PR NUMBER", "BUYER", "SOLD ITEMS", "QTY", "UNIT PRICE", "TOTAL", "GRAND TOTAL", "MOP / NOTE"], body, null,
        [null, null, null, null, null, QTY, NUM, NUM, NUM, null], fills);
    descCells.forEach((d, i) => { if (d) colorItemCell(ar.getCell(2 + i, 5), d); });
    ar.views = [{ state: "frozen", ySplit: 1 }];
    if (body.length) ar.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1 + body.length, column: 10 } };

    // ---- Sheet 3: Item Totals (cash vs online across all booklets, grouped by category) ----
    const it = wb.addWorksheet("Item Totals", { pageSetup: portrait });
    const kinds = [["CASH", "cash"], ["ONLINE", "online"], ...(hasOthers ? [["OTHERS", "others"]] : [])];
    const width = 2 + kinds.length * 2 + 2;
    it.columns = [{ width: 44 }, { width: 13 }, ...Array.from({ length: width - 2 }, () => ({ width: 14 }))];
    const heads = ["ITEM NAME", "Selling Price", ...kinds.flatMap(([l]) => [`${l} QTY`, `${l} AMOUNT`]), "TOTAL QTY", "TOTAL AMOUNT"];
    heads.forEach((h, i) => { const c = it.getCell(1, 1 + i); c.value = h; styleCell(c); c.font = { bold: true }; c.fill = BAND_FILL; });
    let r = 2;
    const itemRows = [], grand = new Array(width).fill(0);
    consolidatedItems(list).forEach(g => {
        const gc = it.getCell(r, 1); gc.value = g.name;
        for (let n = 1; n <= width; n++) { const c = it.getCell(r, n); styleCell(c); c.fill = GREEN_FILL; c.font = { bold: true }; c.alignment = { horizontal: "left", vertical: "middle" }; }
        r += 1;
        g.rows.forEach(row => {
            const qtys = kinds.map(([, k]) => row[k].qty), amts = kinds.map(([, k]) => row[k].total);
            const vals = [row.desc, row.price, ...kinds.flatMap((_, i) => [qtys[i], amts[i]]), round2(qtys.reduce((a, b) => a + b, 0)), round2(amts.reduce((a, b) => a + b, 0))];
            vals.forEach((v, j) => {
                const c = it.getCell(r, 1 + j);
                c.value = v; styleCell(c);
                c.alignment = { horizontal: j ? "right" : "left", vertical: "middle", wrapText: true };
                if (j === 1) c.numFmt = NUM;
                else if (j >= 2) c.numFmt = (j - 2) % 2 === 0 && j < width - 2 ? QTY : (j === width - 2 ? QTY : NUM);
                if (j >= 2) grand[j] = round2(grand[j] + v);
            });
            colorItemCell(it.getCell(r, 1), row.desc);
            itemRows.push(r);
            r += 1;
        });
    });
    const totalRow = r;
    for (let n = 1; n <= width; n++) {
        const c = it.getCell(totalRow, n);
        styleCell(c); c.font = { bold: true }; c.fill = GREY;
        if (n === 1) c.value = "TOTAL";
        else if (n >= 3) { c.value = itemRows.length ? { formula: `SUM(${col(n)}2:${col(n)}${totalRow - 1})`, result: grand[n - 1] } : 0; c.numFmt = (n - 3) % 2 === 0 && n < width ? QTY : (n === width - 1 ? QTY : NUM); }
    }
    it.views = [{ state: "frozen", ySplit: 1 }];
    return wb;
}

export async function downloadConsolidatedXlsx(booklets) {
    const list = sortedBooklets(booklets);
    await loadScript(LIBS.exceljs);
    const wb = buildConsolidatedWorkbook(window.ExcelJS, list);
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url; a.download = list.length ? `PR Consolidated ${list[0].s.firstPr}-${list[list.length - 1].s.lastPr}.xlsx` : "PR Consolidated.xlsx";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
}
