// Run with: node test.mjs (or open test.html through a local web server)
const assert = {
    ok(v, m) { if (!v) throw new Error(m || "not ok"); },
    equal(a, b, m) { if (a !== b) throw new Error((m || "equal") + ": " + a + " !== " + b); },
    deepEqual(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("deepEqual: " + JSON.stringify(a) + " vs " + JSON.stringify(b)); },
};
import { itemColor, flatten, toTSV, checkPr, nextPr, mopText, filterEntries, dateFarFromBooklet, buyerSuggestions, bookletStart, bookletLabel, bookletStats, bookletStarts, paymentSplit, resolveShortcut, reviewSequence, reviewProgress, pesoWords, bookletSummary, summaryTSV, markSummary, compressRanges, parseSheet, importChanges, analytics, skipMarked, withMarks, salesSummary, salesCategory, periodOf, salesSummaryCSV, sheetDescFor, salesMatrix, SHEET_ROWS, itemShortcut, itemCategory, prCategory, priceChanges, categoryGroups, normBank, changedSinceCheck } from "./logic.js";
import { SHEET_0920 } from "./seed-sheet.js";

const entries = [
    { id: "pr_42751", pr: 42751, date: "2026-09-13", buyer: "Anonymous", mop: "", mopRef: "", items: [{ desc: "Book 1: One by One 4th Edition", qty: 2, price: 50 }] },
    { id: "pr_42752", pr: 42752, date: "2026-09-13", buyer: "Anonymous", mop: "", mopRef: "", items: [{ desc: "Real Talk", qty: 3, price: 25 }] },
    { id: "pr_42753", pr: 42753, date: "2026-09-13", buyer: "Anonymous", mop: "Invoice", mopRef: "689746", items: [{ desc: "Book 1: One by One 4th Edition", qty: 2, price: 50 }] },
    { id: "pr_42754", pr: 42754, date: "2026-09-13", buyer: "Anonymous", mop: "", mopRef: "", items: [{ desc: "Accountability Card", qty: 10, price: 2 }, { desc: "Real Talk", qty: 2, price: 25 }] },
    { id: "pr_42755", pr: 42755, date: "2026-09-13", buyer: "Anonymous", mop: "", mopRef: "", items: [{ desc: "Book 11 : Spiritual Warfare", qty: 1, price: 55 }, { desc: "Book 12 : Leadership Skills", qty: 1, price: 85 }] },
    { id: "pr_42756", pr: 42756, date: "2026-09-13", buyer: "Anonymous", mop: "", mopRef: "", items: [{ desc: "Book 7: Family Life 3rd Edition", qty: 1, price: 80 }] },
];

const rows = flatten([...entries].reverse());
assert.deepEqual(rows.map(r => r.grand), [100, 175, 275, 295, 345, 400, 485, 565]);
assert.deepEqual(rows.map(r => r.total), [100, 75, 100, 20, 50, 55, 85, 80]);
assert.equal(mopText(entries[2]), "INVOICE REF # 689746");
assert.equal(toTSV(rows).split("\n")[5].split("\t")[0], "", "continuation row hides date");
assert.equal(nextPr(entries), 42757);
assert.equal(checkPr(entries, 42753).duplicate, true);
assert.equal(checkPr(entries, 42753, "pr_42753").duplicate, false);
assert.equal(checkPr(entries, 42760).gap, true);
assert.equal(checkPr(entries, 42757).gap, false);
assert.equal(filterEntries(entries, { q: "real talk" }).length, 2);
assert.equal(flatten(filterEntries(entries, { q: "real talk" })).at(-1).grand, 75 + 20 + 50); // whole PR is kept when any line matches
// Booklets of 50 sheets: 42701-42750
assert.equal(bookletStart(42701), 42701);
assert.equal(bookletStart(42750), 42701);
assert.equal(bookletStart(42751), 42751);
assert.equal(bookletStart(42800), 42751);
assert.equal(bookletStart(42801), 42801);
assert.equal(bookletLabel(42701), "42701 - 42750");
const bk = bookletStats([...entries, { id: "x", pr: 42760, items: [] }], 42751);
assert.equal(bk.used, 7);
assert.deepEqual(bk.missing, [42757, 42758, 42759]);
assert.equal(bk.complete, false);
assert.deepEqual(bookletStarts([...entries, { id: "y", pr: 42801, items: [] }]), [42751, 42801]);
assert.equal(filterEntries([...entries, { id: "y", pr: 42801, date: "2026-09-14", items: [] }], { booklet: 42801 }).length, 1);
// Cash vs online split (no MOP counts as cash; Invoice is online)
const split = paymentSplit(flatten(entries));
assert.equal(split.online, 100);            // PR 42753 paid by invoice
assert.equal(split.cash, 565 - 100);
assert.deepEqual(split.byMethod, { Cash: 465, Invoice: 100 });
// Amount in words
assert.equal(pesoWords(30), "Thirty pesos only");
assert.equal(pesoWords(120), "One hundred twenty pesos only");
assert.equal(pesoWords(1), "One peso only");
assert.equal(pesoWords(1255.5), "One thousand two hundred fifty-five pesos and 50/100 only");
assert.equal(pesoWords(0), "Zero pesos only");
assert.equal(pesoWords(1000), "One thousand pesos only");
assert.equal(pesoWords(2500000), "Two million five hundred thousand pesos only");

// Review: sequence, progress, marks
{
    const es = [
        { id: "pr_42751", pr: 42751, date: "2026-09-13", items: [], checkedAt: 111 },
        { id: "pr_42752", pr: 42752, date: "2026-09-13", items: [] },
        { id: "pr_42755", pr: 42755, date: "2026-09-13", items: [] },
        { id: "pr_42801", pr: 42801, date: "2026-09-14", items: [] },
    ];
    let seq = reviewSequence(es, [], 42751);
    assert.deepEqual(seq.map(s => s.pr), [42751, 42752, 42753, 42754, 42755]);
    assert.deepEqual(seq.map(s => s.type), ["entry", "entry", "missing", "missing", "entry"]);
    let pg = reviewProgress(seq);
    assert.equal(pg.checked, 1); assert.equal(pg.entries, 3); assert.equal(pg.missing, 2); assert.equal(pg.done, false);
    const marks = [{ id: "pr_42753", pr: 42753, status: "void", at: 222 }, { id: "pr_42754", pr: 42754, status: "unused", at: 333 }];
    seq = reviewSequence(es, marks, 42751);
    assert.deepEqual(seq.map(s => s.type), ["entry", "entry", "mark", "mark", "entry"]);
    pg = reviewProgress(seq);
    assert.equal(pg.missing, 0); assert.equal(pg.done, false); // two PRs still unchecked
    es[1].checkedAt = 444; es[2].checkedAt = 555;
    pg = reviewProgress(reviewSequence(es, marks, 42751));
    assert.equal(pg.done, true); assert.equal(pg.lastAt, 555);
    assert.deepEqual(reviewSequence(es, [], 42701), []);
    assert.deepEqual(bookletStats(es, 42751, marks).missing, []);
    assert.deepEqual(bookletStats(es, 42751).missing, [42753, 42754]);
    assert.equal(filterEntries(es, { unchecked: true }).length, 1);
}

// Split payment: PR 42760 total 300 = 100 cash + 200 invoice, two line items
const splitEntry = { id: "pr_42760", pr: 42760, date: "2026-09-13", buyer: "Anonymous", mop: "Split", mopRef: "",
    payments: [{ method: "Cash", amount: 100 }, { method: "Invoice", amount: 200, ref: "689746" }],
    items: [{ desc: "Real Talk", qty: 4, price: 25 }, { desc: "Accountability Card", qty: 100, price: 2 }] };
assert.equal(mopText(splitEntry), "Cash 100.00 + INVOICE REF # 689746 200.00");
const sp = paymentSplit(flatten([splitEntry]));
assert.equal(sp.cash, 100);
assert.equal(sp.online, 200);
assert.deepEqual(sp.byMethod, { Cash: 100, Invoice: 200 });

// Item shorthand
const cat = [
    "GLC Book 1: One by One", "GLC Book 1: Filipino One by One", "GLC Book 5: Starting Point for small group (New)",
    "GLC Book 5: Starting Point for small group (Old)", "GLC Book 7: The Family Life (New)", "GLC Book 7: The Family Life",
    "GLC Book 12: Leadership Skills", "Gospel Tracts English (New)", "Gospel Tracts Tagalog (New)", "Dare 2 Share", "Accountability Card", "Real Talk Booklet",
].map((desc, i) => ({ desc, price: i + 1 }));
cat.push({ desc: "Motivate English", price: 250, code: "mot" });
const one = t => { const r = resolveShortcut(cat, t); return r.status === "one" ? r.items[0].desc : r.status; };
assert.equal(one("gte"), "Gospel Tracts English (New)");
assert.equal(one("GTT"), "Gospel Tracts Tagalog (New)");
assert.equal(one("b1"), "GLC Book 1: One by One");
assert.equal(one("fb1"), "GLC Book 1: Filipino One by One");
assert.equal(one("b12"), "GLC Book 12: Leadership Skills");
assert.equal(one("b5"), "many");
assert.equal(one("b5n"), "GLC Book 5: Starting Point for small group (New)");
assert.equal(one("b5o"), "GLC Book 5: Starting Point for small group (Old)");
assert.equal(one("b7"), "GLC Book 7: The Family Life");
assert.equal(one("d2s"), "Dare 2 Share");
assert.equal(one("ac"), "Accountability Card");
assert.equal(one("mot"), "Motivate English");
assert.equal(one("zzz"), "none");
assert.equal(one("Dare 2 Share"), "none", "exact names are never treated as shorthand");
{
    const { entries: es, skipped } = parseSheet(SHEET_0920);
    assert.equal(es.length, 50, "50 PRs");
    assert.equal(skipped.length, 0, "no skipped");
    assert.equal(es[4].mop + "|" + es[4].mopRef, "Invoice|302351");
    assert.equal(es[45].mopRef, "2B6D EF8A0F45");
    assert.equal(es[3].items.length, 2);
    assert.equal(es[0].buyer, "Anonymous");
    const rows = flatten(es);
    assert.equal(rows[rows.length - 1].grand, 8841, "sheet total");
    const hdr = "DATE\tPR NUMBER\tBUYER\tSOLD ITEMS\tQTY\tUNIT PRICE\tTOTAL\tGRAND TOTAL\tMOP\n";
    assert.equal(parseSheet(hdr + SHEET_0920 + "\n\t\t\t\t\t\t8,841.00\t8,841.00").entries.length, 50, "header and total line ignored");
    assert.equal(parseSheet(SHEET_0920).warnings.length, 0, "a good sheet has no total mismatches");
    // Safety checks before importing: total mismatch warning and what would be replaced.
    const bad = parseSheet("9/20/2026\t7\tAna\tReal Talk\t2\t25\t99.00\t99.00\t");
    assert.equal(bad.warnings.length, 1, "wrong total is flagged");
    // Void / not used rows as written by the PDF / Excel export (tag in the buyer column) and by copy / CSV (tag in the items column).
    const mk = parseSheet("\t55802\tNOT USED\t\t\t\t\t\t\n\t55804\tVOID\tCancelled sheet, no sale\t\t\t\t\t\n\t55806\t\tNot used\t\t\t\t\t");
    assert.equal(mk.marks.map(m => m.pr + m.status).join(","), "55802unused,55804void,55806unused", "export marks import back");
    assert.equal(mk.entries.length + "|" + mk.skipped.length, "0|0");
    const old = [{ id: "pr_7", pr: 7, date: "2026-09-20", buyer: "Ana", items: [{ desc: "Real Talk", qty: 1, price: 25 }] },
                 { id: "pr_8", pr: 8, date: "2026-09-20", buyer: "Bo", items: [{ desc: "Real Talk", qty: 1, price: 25 }] }];
    const ch = importChanges(parseSheet("9/20/2026\t7\tAna\tReal Talk\t2\t25\t50.00\t50.00\t\n9/20/2026\t8\tBo\tReal Talk\t1\t25\t25.00\t25.00\t\n9/20/2026\t9\tCy\tReal Talk\t1\t25\t25.00\t25.00\t"), old);
    assert.equal(ch.replaced.length + "|" + ch.same.length + "|" + ch.added.length, "1|1|1", "replaced / identical / new");
    assert.equal(ch.replaced[0].diffs[0], "total 25.00 -> 50.00");
}
{
    const es = [{ id: "pr_1", pr: 1, date: "2026-09-20", buyer: "A", mop: "Cash", items: [{ desc: "x", qty: 1, price: 3 }] },
                { id: "pr_4", pr: 4, date: "2026-09-20", buyer: "A", mop: "Cash", items: [{ desc: "x", qty: 2, price: 3 }] }];
    const mk = [{ pr: 2, status: "void" }, { pr: 3, status: "unused" }];
    assert.equal(nextPr(es, mk), 5);
    assert.equal(nextPr([es[0]], mk), 4, "marks count toward the next number");
    assert.equal(skipMarked(2, mk), 4);
    assert.equal(checkPr([es[0]], 4, null, mk).gap, false, "marked numbers are not a gap");
    assert.equal(checkPr([es[0]], 5, null, mk).gap, true);
    assert.equal(checkPr(es, 2, null, mk).marked, "void");
    const rows = withMarks(flatten(es), mk);
    assert.deepEqual(rows.map(r => r.pr), [1, 2, 3, 4]);
    assert.equal(rows[3].grand, 9, "marks do not change totals");
    assert.equal(toTSV(rows).split("\n")[2], "\t2\t\tVOID\t\t\t\t\t");
    assert.equal(withMarks(flatten(es), mk, { booklet: 51 }).length, 2, "other booklets hide marks");
}
{
    const mk = (pr, mop, items, x = {}) => ({ id: "pr_" + pr, pr, date: "2026-08-23", buyer: "A", mop, mopRef: "", items, ...x });
    const es = [
        mk(1, "Cash", [{ desc: "English", qty: 10, price: 3 }]),
        mk(2, "Invoice", [{ desc: "English", qty: 200, price: 3 }, { desc: "Tagalog", qty: 150, price: 3 }]),
        mk(3, "Split", [{ desc: "Tagalog", qty: 10, price: 3 }, { desc: "English", qty: 10, price: 3 }], { date: "2026-08-30", payments: [{ method: "Cash", amount: 45 }, { method: "GCash", amount: 15 }] }),
    ];
    const s = bookletSummary(es);
    assert.equal(s.dateRange, "8/23/2026 \u2013 8/30/2026");
    assert.equal(s.firstPr + "-" + s.lastPr, "1-3");
    assert.equal(s.cash.total, 75, "cash: 30 + 45");
    assert.equal(s.online.total, 1065, "online: 1050 + 15");
    assert.equal(s.cash.rows.find(r => r.desc === "English").qty, 10, "whole quantity only; the divided item is its own row");
    assert.equal(s.online.rows.find(r => r.desc === "English").qty, 200);
    const sc = s.cash.rows.filter(r => r.split), so = s.online.rows.filter(r => r.split);
    assert.equal(sc.length, 1, "one divided item: Tagalog is fully cash, English is split");
    assert.deepEqual([sc[0].desc, sc[0].qty, sc[0].price, sc[0].total], ["English (Split Payment) PR # 3", 10, 3, 15]);
    assert.deepEqual([so[0].desc, so[0].qty, so[0].price, so[0].total], ["English (Split Payment) PR # 3", 10, 3, 15]);
    assert.equal(s.cash.rows.find(r => r.desc === "Tagalog").qty, 10, "fully cash item stays a normal row");
    assert.equal(s.cash.rows.every(r => Number.isInteger(r.qty)), true, "no fractional quantities");
    assert.equal(categoryGroups(s.cash).flatMap(g => g.rows).filter(r => r.split).length, 1, "split rows stay in a category");
    assert.equal(s.cash.total + s.online.total, 1140, "nothing lost");
    assert.equal(summaryTSV(s).split("\n")[0], "PR No.: 1-3\t\t\tDate: 8/23/2026 \u2013 8/30/2026");
    assert.equal(summaryTSV(s).includes("English\t200\t3.00\t600.00"), true, "2-decimal price and total");
    assert.equal(summaryTSV(s).includes("English (Split Payment) PR # 3\t10\t3.00\t15.00"), true, "split rows copy as plain text");
}
{ // cash remarks: first row of the PR only; payment text unchanged
    const e = { id: "pr_5", pr: 5, date: "2026-08-23", buyer: "A", mop: "Cash", mopRef: "", remarks: " Paid in advance ", items: [{ desc: "English", qty: 1, price: 3 }, { desc: "Tagalog", qty: 1, price: 3 }] };
    const rows = flatten([e]);
    assert.deepEqual(rows.map(r => r.remarks), ["Paid in advance", ""], "remark on the first row only, trimmed");
    assert.equal(rows[0].mop, "Cash", "mop text is not changed (copy and import rely on it)");
    assert.equal(flatten([{ ...e, remarks: undefined }])[0].remarks, "", "no remark means empty");
}
{ // 1,300 paid as 1,000 cash + 300 online
    const e = { id: "pr_9", pr: 9, date: "2026-08-23", buyer: "A", mop: "Split", items: [{ desc: "GLC Graduation Fee", qty: 1, price: 1300 }], payments: [{ method: "Cash", amount: 1000 }, { method: "Online Payment", channel: "GCash", ref: "1", amount: 300 }] };
    const s = bookletSummary([e]);
    assert.deepEqual(s.cash.rows.map(r => [r.qty, r.price, r.total, !!r.split]), [[1, 1300, 1000, true]]);
    assert.deepEqual(s.online.rows.map(r => [r.qty, r.price, r.total, !!r.split]), [[1, 1300, 300, true]]);
    assert.equal(s.cash.total, 1000); assert.equal(s.online.total, 300);
}
assert.equal(compressRanges([42750,42746,42747,42748,42703]), "42703, 42746-42748, 42750");
{ const m = markSummary([{ pr: 42703, status: "void" }, { pr: 42749, status: "unused" }, { pr: 42750, status: "unused" }, { pr: 42801, status: "void" }], 42701);
  assert.equal(m.voidText, "42703"); assert.equal(m.unusedText, "42749-42750"); assert.equal(m.void.length, 1, "other booklets excluded"); }
assert.equal(itemColor("GLC Book 4: CCF DNA"), "#0A6CB8", "book 4 is blue");
assert.equal(itemColor("Book 11: Spiritual Warfare"), "#5A1818", "book 11 is maroon");
assert.equal(itemColor("GLC Book 1: Filipino One by One"), itemColor("GLC Book 1: One by One"), "same book, same color");
assert.equal(itemColor("Gospel Tracts English (New)"), "#1B8EA0", "tracts are teal");
assert.equal(itemColor("PCS Card"), null, "no color for other items");
// search words (AND), amount, PR range, payment and month filters; date far from the booklet
{
    const es = [
        { id: 'pr_42701', pr: 42701, date: '2026-09-01', buyer: 'ANA', mop: 'Cash', items: [{ desc: 'BOOK A', qty: 1, price: 1500 }] },
        { id: 'pr_42702', pr: 42702, date: '2026-09-03', buyer: 'BEN', mop: 'GCash', items: [{ desc: 'BOOK B', qty: 2, price: 100 }] },
        { id: 'pr_42703', pr: 42703, date: '2026-09-05', buyer: 'CAL', mop: 'Split', payments: [{ method: 'Cash', amount: 50 }, { method: 'GCash', amount: 50 }], items: [{ desc: 'BOOK A', qty: 1, price: 100 }] },
    ];
    assert.equal(filterEntries(es, { q: 'book a ana' }).length, 1);
    assert.equal(filterEntries(es, { q: '1500' }).length, 1);
    assert.equal(filterEntries(es, { q: '42702-42703' }).length, 2);
    assert.equal(filterEntries(es, { mop: 'GCash' }).length, 2); // includes the split's GCash part
    assert.equal(filterEntries(es, { mop: 'Online Payment' }).length, 2); // any non-cash method, incl. the split's online part
    assert.equal(filterEntries(es, { month: '2026-09' }).length, 3);
    assert.equal(filterEntries(es, { month: '2026-10' }).length, 0);
    assert.equal(dateFarFromBooklet(es, 42704, '2026-09-20'), null);
    assert.equal(dateFarFromBooklet(es, 42704, '2025-09-20').days > 300, true);
    assert.equal(dateFarFromBooklet(es.slice(0, 2), 42704, '2025-09-20'), null); // too little data to judge
}
console.log("all tests passed");


// Sales summary per week (Sunday-Saturday) and per month
assert.equal(salesCategory("GLC Book 7: The Family Life (New)"), "GLC BOOKS");
assert.equal(salesCategory("Gospel Tracts English (New)"), "GOSPEL TRACTS");
assert.equal(salesCategory("GLC Jacket (Black)"), "MERCH");
assert.equal(salesCategory("Real Talk Booklet"), "DISCIPLESHIP MATERIALS");
assert.equal(periodOf("2026-09-13", "week").from, "2026-09-13"); // a Sunday
assert.equal(periodOf("2026-09-19", "week").to, "2026-09-19");
assert.equal(periodOf("2026-09-20", "week").from, "2026-09-20");
assert.equal(periodOf("2026-02-10", "month").to, "2026-02-28");
const sales = [
    { id: "a", pr: 1, date: "2026-09-13", items: [{ desc: "GLC Book 1: One by One", qty: 2, price: 50 }], mop: "Cash" },
    { id: "b", pr: 2, date: "2026-09-19", items: [{ desc: "Real Talk Booklet", qty: 2, price: 25 }], mop: "GCash" },
    { id: "c", pr: 3, date: "2026-09-20", items: [{ desc: "Gospel Tracts English (New)", qty: 10, price: 3 }], mop: "Cash" },
    { id: "d", pr: 4, date: "2026-10-01", items: [{ desc: "GLC Jacket (Black)", qty: 1, price: 1000 }], mop: "Cash" },
];
const wk = salesSummary(sales, "week");
assert.deepEqual(wk.map(w => [w.receipts, w.units, w.total]), [[2, 4, 150], [1, 10, 30], [1, 1, 1000]]);
assert.equal(wk[0].online, 50);
assert.equal(wk[0].cash, 100);
const mo = salesSummary(sales, "month");
assert.deepEqual(mo.map(m => [m.label, m.receipts, m.total]), [["September 2026", 3, 180], ["October 2026", 1, 1000]]);
assert.equal(salesSummaryCSV(mo, "month").split("\r\n").length, 4);

// Monitoring sheet matrix
assert.equal(sheetDescFor("GLC Book 7: The Family Life (Old)"), "GLC Book 7: The Family Life (OLD)");
assert.equal(sheetDescFor("Book 1: One by One 4th Edition"), "GLC Book 1: One by One (NEW)");
assert.equal(sheetDescFor("GLC Book 1: Filipino One by One"), "GLC Book 1 (Filipino): One by One");
assert.equal(sheetDescFor("Book 11 : Spiritual Warfare"), "GLC Book 11: Spiritual Warfare");
assert.equal(sheetDescFor("Gospel Tracts Tagalog (New)"), "Gospel Tract Tagalog");
assert.equal(sheetDescFor("70X7 USB"), "70X7 USB");
assert.equal(sheetDescFor("70X7 Work Books"), "70X7 Workbook");
assert.equal(sheetDescFor("Motivate Chinese"), "Motivate Book (Chinese)");
assert.equal(sheetDescFor("GLC Jacket (Black)"), null);
assert.equal(sheetDescFor("BLACK GLC Jacket - 2XL"), "BLACK GLC Jacket - 2XL");
assert.equal(sheetDescFor("GREEN GLC Polo Shirt - Medium"), "GREEN GLC Polo Shirt - Medium");
assert.equal(SHEET_ROWS.length, 71);
assert.equal(SHEET_ROWS.every(r => sheetDescFor(r.desc) === r.desc || /Elevate/.test(r.desc)), true);
const mx = salesMatrix(sales, "week");
assert.equal(mx.rows.find(r => r.desc === "GLC Book 1: One by One (NEW)").qtys[0], 2);
assert.equal(mx.rows.find(r => r.desc === "Gospel Tract English").total, 10);
assert.equal(mx.rows.find(r => r.desc === "GLC Jacket (Black)").category, "OTHER (NOT ON SHEET)");

// Shorthand shown next to each item
const scat = [{ desc: "Gospel Tracts English (New)", price: 3 }, { desc: "GLC Book 7: The Family Life (New)", price: 80 }, { desc: "GLC Book 7: The Family Life", price: 80 },
    { desc: "GLC Book 1: Filipino One by One", price: 50 }, { desc: "Real Talk Booklet", price: 25 }, { desc: "Dgroup kit", price: 200, code: "dk" }];
assert.equal(itemShortcut(scat, scat[0]), "gte");
assert.equal(itemShortcut(scat, scat[2]), "b7");
assert.equal(itemShortcut(scat, scat[1]), "b7n");
assert.equal(itemShortcut(scat, scat[3]), "fb1");
assert.equal(itemShortcut(scat, scat[4]), "rtb");
assert.equal(itemShortcut(scat, scat[5]), "dk");
// CATEGORY column of the final report
assert.equal(itemCategory("Book 6: Basic Doctrines 4th Edition"), "GLC BOOKS");
assert.equal(itemCategory("Motivate Book English"), "DISCIPLESHIP MATERIALS");
assert.equal(itemCategory("Life Goals Magazine 2nd Edition"), "DISCIPLESHIP MATERIALS");
assert.equal(itemCategory("True Life Payment"), "GLC EVENTS");
assert.equal(itemCategory("BLACK GLC Jacket - XL"), "MERCH");
assert.equal(itemCategory("Gospel Tracts English (New)"), "GOSPEL TRACTS");
assert.equal(itemCategory("Mystery item"), "OTHER");
assert.equal(prCategory({ items: [{ desc: "Motivate Book English" }, { desc: "Life Goals Magazine 2nd Edition" }] }), "DISCIPLESHIP MATERIALS");
assert.equal(prCategory({ items: [{ desc: "GLC Book 3: The Holy Spirit" }, { desc: "BLACK GLC Jacket - XL" }] }), "GLC BOOKS / MERCH");
assert.equal(flatten([{ id: "q", pr: 5, date: "2026-09-13", buyer: "x", mop: "Cash", items: [{ desc: "True Life Payment", qty: 1, price: 1300 }] }])[0].category, "GLC EVENTS");
assert.equal(itemCategory("GLC Jacket"), "MERCH"); // no size, still merch
assert.equal(itemCategory("GLC Book 8: Something New"), "GLC BOOKS");

// Price history
const ph = priceChanges(
    [{ desc: "A", price: 10 }, { desc: "B", price: 5 }, { desc: "C", price: 1 }],
    [{ desc: "a", price: 12 }, { desc: "B", price: 5 }, { desc: "D", price: 7 }]);
assert.deepEqual(ph.map(c => [c.desc, c.kind, c.oldPrice, c.newPrice]), [["a", "changed", 10, 12], ["D", "added", null, 7], ["C", "removed", 1, null]]);
assert.equal(priceChanges([{ desc: "A", price: 1 }], [{ desc: "A", price: 1 }]).length, 0);

// Items by category sheet
{
    const sec = { rows: [
        { desc: "TLR Participant's workbook", qty: 2, price: 25, total: 50 },
        { desc: "Book 2: Spiritual Disciplines", qty: 9, price: 60, total: 540 },
        { desc: "Book 1: One by One (NEW)", qty: 14, price: 50, total: 700 },
        { desc: "True Life Retreat Payment", qty: 2, price: 1300, total: 2600 },
        { desc: "GLC Jacket - Large", qty: 1, price: 1000, total: 1000 },
        { desc: "Gospel Tract English", qty: 5, price: 3, total: 15 },
        { desc: "Mystery Thing", qty: 1, price: 1, total: 1 },
    ], total: 4906 };
    const g = categoryGroups(sec);
    assert.deepEqual(g.map(x => x.name), ["GLC BOOKS", "GOSPEL TRACTS", "DISCIPLESHIP MATERIALS", "GLC MERCH", "GLC EVENTS", "OTHER"]);
    assert.equal(g[0].rows[0].desc, "Book 1: One by One (NEW)"); // sheet order, not alphabetical
    assert.deepEqual(g[3].rows.map(r => r.desc), ["GLC Jacket - Large"]);
    assert.deepEqual(g[4].rows.map(r => r.desc), ["True Life Retreat Payment"]);
    assert.equal(itemCategory("Baptismal Certificate"), "GLC EVENTS");
    assert.equal(itemCategory("GLC Graduation"), "GLC EVENTS");
    assert.equal(itemCategory("TLR Payment (Participant)"), "GLC EVENTS");
    assert.equal(categoryGroups({ rows: [], total: 0 }).length, 0);
}

// TLR / IDC shirts and Dare to Share belong to DISCIPLESHIP MATERIALS, not MERCH
for (const d of ["IDC T-Shirt", "IDC T-shirt", "TLR T-SHIRT", "TLR T-Shirt Large", "TLR Shirt", "TLR Shirt - Small", "Dare to Share Workbook", "Dare 2 Share", "Date to Share Workbook"]) {
    assert.equal(itemCategory(d), "DISCIPLESHIP MATERIALS", d);
    assert.equal(salesCategory(d), "DISCIPLESHIP MATERIALS", d);
}
assert.equal(itemCategory("GLC Polo Shirt"), "MERCH");
assert.equal(salesCategory("GLC Polo Shirt"), "MERCH");
assert.equal(sheetDescFor("Dare to Share Workbook"), "Dare 2 Share");

// ---- Analytics ----
{
    const row = (id, pr, date, mop, items) => ({ id: "pr_" + id, pr, date, buyer: "A", mop, mopRef: mop === "Invoice" ? "1" : "", items });
    const es = [
        row(55801, 55801, "2026-10-04", "Cash", [{ desc: "Real Talk", qty: 3, price: 25 }, { desc: "Accountability Card", qty: 10, price: 2 }]),
        row(55803, 55803, "2026-10-05", "Invoice", [{ desc: "Real Talk", qty: 2, price: 25 }]),
        row(55805, 55805, "2026-10-05", "Cash", [{ desc: "Real Talk", qty: 1, price: 25 }]),
        row(55808, 55808, "2026-10-06", "Cash", [{ desc: "Real Talk", qty: 1, price: 25 }]),
    ];
    const mk = [{ pr: 55802, status: "unused" }, { pr: 55804, status: "void" }];
    const a = analytics(es, mk);
    assert.equal(a.receipts + "|" + a.total + "|" + a.cash + "|" + a.online, "4|195|145|50", "totals");
    assert.equal(a.avgReceipt, 48.75, "average receipt");
    assert.equal(a.bestDay.date + "|" + a.bestDay.total, "2026-10-04|95", "best day");
    assert.equal(a.biggest.pr, 55801, "biggest receipt");
    assert.equal(a.weekdays[0].total + "|" + a.weekdays[1].total + "|" + a.weekdays[2].total, "95|75|25", "weekday totals (Oct 4, 2026 is a Sunday)");
    assert.equal(a.days.length + "|" + a.activeDays, "3|3", "days");
    assert.equal(a.categories.find(c => c.category === "DISCIPLESHIP MATERIALS").total, 195, "category total");
    assert.equal(a.methods[0].method + "|" + a.methods[0].share, "Cash|74.36", "payment methods, share in percent");
    assert.equal(a.topItems[0].desc + "|" + a.topItems[0].total, "Real Talk|175", "top item");
    assert.equal(a.marks.void + "|" + a.marks.unused + "|" + a.marks.missing, "1|1|2", "55806 and 55807 are missing; marked numbers are not");
    const r = analytics(es, mk, { from: "2026-10-05" });
    assert.equal(r.receipts + "|" + r.total, "3|100", "date range");
    assert.equal(r.marks.missing, 2, "PR number counts ignore the date range");
    const none = analytics([], []);
    assert.equal(none.receipts + "|" + none.total + "|" + none.avgReceipt + "|" + none.bestDay, "0|0|0|null", "empty data does not break");
}

// ---- Booklet exports (Node only: needs the bundled ExcelJS / jsPDF libraries) ----
if (typeof process !== "undefined" && process.versions && process.versions.node) {
    const { buildSummaryWorkbook, buildBookletPdf } = await import("./export.js");
    const { createRequire } = await import("node:module");
    const fs = await import("node:fs");
    const vm = await import("node:vm");
    const ExcelJS = createRequire(import.meta.url)("./vendor/exceljs.min.js");
    const es = [
        { id: "pr_55801", pr: 55801, date: "2026-10-04", buyer: "Pinky Palaguittu", mop: "Cash", mopRef: "", remarks: "Paid in advance", items: [{ desc: "Real Talk", qty: 3, price: 25 }, { desc: "Accountability Card", qty: 10, price: 2 }] },
        { id: "pr_55803", pr: 55803, date: "2026-10-04", buyer: "Gerry T. Torreja", mop: "Invoice", mopRef: "689746", items: [{ desc: "Real Talk", qty: 2, price: 25 }] },
    ];
    const mk = [{ pr: 55802, status: "unused" }, { pr: 55804, status: "void" }];
    const s = { ...bookletSummary(es), ...markSummary(mk, 55801), firstPr: 55801, lastPr: 55850 };
    const counts = [{ value: 100, kind: "Bill", count: 1, amount: 100 }];

    // XLSX: Void / Not used numbers are rows between the receipts, and nothing else mentions them.
    const ws = buildSummaryWorkbook(ExcelJS, s, es, counts, "Ynah Orgasan").getWorksheet("PR Booklet");
    const cell = (r, c) => { const v = ws.getRow(r).getCell(c).value; return v == null ? "" : v; };
    const body = [];
    for (let r = 2; !String(cell(r, 1)).startsWith("***"); r++) body.push(r);
    assert.equal(body.map(r => cell(r, 2) || "").filter(Boolean).join(","), "55801,55802,55803,55804", "marked numbers sit between the receipts");
    const rowOf = pr => body.find(r => cell(r, 2) === pr);
    assert.equal(cell(rowOf(55802), 3) + "|" + cell(rowOf(55802), 4) + "|" + cell(rowOf(55802), 7), "NOT USED||", "not used row: tag only, no note, no amount");
    assert.equal(cell(rowOf(55804), 3) + "|" + cell(rowOf(55804), 4), "VOID|Cancelled sheet, no sale");
    let allText = "";
    ws.eachRow(row => row.eachCell(c => { allText += " " + c.value; }));
    assert.equal(allText.includes("NOT USED:"), false, "no NOT USED note under the table");
    assert.equal(allText.includes("VOID: 55804"), true, "VOID note is kept");
    assert.equal(allText.includes("Cash Sales"), true);
    assert.equal(cell(rowOf(55804), 7) + cell(rowOf(55804), 8), "", "marked rows add no amount");

    // Export -> paste -> import gives back the same receipts and marks.
    const pasted = body.map(r => Array.from({ length: 9 }, (_, i) => cell(r, i + 1)).join("\t")).join("\n");
    const back = parseSheet(pasted);
    assert.equal(back.entries.map(e => e.pr + e.buyer + e.items.length + e.mop).join(","), "55801Pinky Palaguittu2Cash,55803Gerry T. Torreja1Invoice", "receipts round-trip");
    assert.equal(back.marks.map(m => m.pr + m.status).join(","), "55802unused,55804void", "marks round-trip");
    assert.equal(cell(rowOf(55801), 9), "Note: Paid in advance", "cash remark sits in the MOP column, first row only");
    assert.equal(cell(body.find(r => cell(r, 4) === "Accountability Card"), 9), "", "not repeated on the next item row");
    assert.equal(back.entries[0].remarks + "|" + back.entries[0].mop, "Paid in advance|Cash", "remark round-trips and does not turn the receipt into an online payment");
    assert.equal(back.skipped.length + "|" + back.warnings.length, "0|0", "nothing skipped or flagged");

    // PDF: the same rows (the text is stored uncompressed, so it can be searched).
    globalThis.window = globalThis;
    globalThis.document = { head: { appendChild(el) { try { vm.runInThisContext(fs.readFileSync(new URL(el.src, import.meta.url), "utf8")); el.onload(); } catch (e) { el.onerror(e); } } }, createElement: () => ({}) };
    const raw = (await buildBookletPdf(s, es, counts, "Ynah Orgasan")).output();
    assert.equal(raw.includes("(NOT USED)") && raw.includes("(55802)"), true, "PDF has the not used row");
    assert.equal(raw.includes("(VOID)") && raw.includes("(Cancelled sheet, no sale)"), true, "PDF has the void row");
    assert.equal(raw.includes("NOT USED: 55802"), false, "PDF has no NOT USED note under the table");
    assert.equal(raw.includes("(VOID: 55804)"), true, "PDF keeps the VOID note");
    assert.equal(raw.includes("(Note: Paid in advance)"), true, "PDF shows the cash remark");
    { // split PR with a remark: payment text, then the remark on a second line
        const sp = { id: "pr_55810", pr: 55810, date: "2026-10-05", buyer: "Ma. Victoria Cabigas", mop: "Split", remarks: "Balance next week",
            items: [{ desc: "GLC Graduation Fee", qty: 1, price: 1300 }],
            payments: [{ method: "Cash", amount: 1000 }, { method: "Online Payment", channel: "GCash", ref: "553940", amount: 300 }] };
        const ses = [sp, { id: "pr_55811", pr: 55811, date: "2026-10-05", buyer: "B", mop: "Cash", items: [{ desc: "Real Talk", qty: 1, price: 25 }] }];
        const ss = { ...bookletSummary(ses), ...markSummary([], 55801), firstPr: 55801, lastPr: 55850 };
        assert.equal(flatten([sp])[0].remarks, "Balance next week");
        assert.equal(flatten([sp])[0].mop, "Cash 1,000.00 + ONLINE PAYMENT - GCash REF # 553940 300.00", "payment text unchanged");
        const sws = buildSummaryWorkbook(ExcelJS, ss, ses, counts, "Y").getWorksheet("PR Booklet");
        const mcell = sws.getRow(2).getCell(9).value;
        assert.equal(mcell, "Cash 1,000.00 + ONLINE PAYMENT - GCash REF # 553940 300.00\nNote: Balance next week", "two-line cell in Excel");
        assert.equal(sws.getRow(2).getCell(9).alignment.wrapText, true);
        assert.equal(sws.getRow(3).getCell(9).value, "", "a cash PR without remark stays blank");
        const sraw = (await buildBookletPdf(ss, ses, counts, "Y")).output();
        assert.equal(sraw.includes("Balance next week"), true, "PDF shows the split remark");
        // export -> paste (Excel copies a line break inside quotes) -> import
        const pasted2 = ["10/05/2026", "55810", "Ma. Victoria Cabigas", "GLC Graduation Fee", "1", "1300", "1300", "1300", `"${mcell}"`].join("\t") + "\n" + ["10/05/2026", "55811", "B", "Real Talk", "1", "25", "25", "1325", ""].join("\t");
        const b2 = parseSheet(pasted2);
        assert.equal(b2.entries.length + "|" + b2.skipped.length, "2|0", "line break in a cell does not break the import");
        assert.equal(b2.entries[0].remarks + "|" + b2.entries[0].mop, "Balance next week|Split", "remark read back, still a split");
        assert.deepEqual(b2.entries[0].payments.map(p => p.method + p.amount), ["Cash1000", "Online Payment300"], "payments read back");
        assert.equal(b2.entries[1].mop, "Cash");
        // a lone quote in a name does not swallow the following rows
        assert.equal(parseSheet(["10/05/2026", "55812", "Ana 5\" ruler", "Real Talk", "1", "25", "25", "25", ""].join("\t") + "\n" + ["10/05/2026", "55813", "B", "Real Talk", "1", "25", "25", "50", ""].join("\t")).entries.length, 2);
    }
    delete globalThis.window; delete globalThis.document;
    // buyer autocomplete
{
    const es = [
        { buyer: 'Ana Cruz', date: '2026-09-01' }, { buyer: 'ANA CRUZ', date: '2026-09-02' }, { buyer: 'Ana Cruz', date: '2026-09-03' },
        { buyer: 'Ben Reyes', date: '2026-09-04' }, { buyer: 'Anonymous', date: '2026-09-05' }, { buyer: 'Cathy Ana', date: '2026-09-06' },
        { buyer: 'Ben Reyes', date: '2026-09-07' },
        { buyer: 'Anonyous', date: '2026-09-08' }, { buyer: 'Anonnymous', date: '2026-09-09' },
    ];
    assert.deepEqual(buyerSuggestions(es, '').map(x => x.name), ['Ana Cruz', 'Ben Reyes', 'Cathy Ana']); // most used first, no Anonymous
    assert.equal(buyerSuggestions(es, 'Anonymous').length, 3); // the default name is not a search
    assert.deepEqual(buyerSuggestions(es, 'ana').map(x => x.name), ['Ana Cruz', 'Cathy Ana']); // prefix match before contains
    assert.equal(buyerSuggestions(es, 'ana')[0].n, 3); // capital variants merged
    assert.deepEqual(buyerSuggestions(es, 'ben re'), [{ name: 'Ben Reyes', n: 2 }]);
    assert.equal(buyerSuggestions(es, 'Ben Reyes').length, 0); // exactly what is typed already
    assert.equal(buyerSuggestions(es, 'zzz').length, 0);
}

console.log("all tests passed (including the exports)");
}

// Online payment channels
{
    const L = await import("./logic.js");
    const mk = (pr, over) => ({ id: "pr_" + pr, pr, date: "2026-09-13", buyer: "A", mop: "Cash", mopRef: "", items: [{ desc: "Gospel Tract English", qty: 10, price: 3 }], ...over });
    const gc = mk(1, { mop: "Online Payment", mopChannel: "GCash", mopRef: "689746" });
    const bdoNoRef = mk(2, { mop: "Online Payment", mopChannel: "BDO" });
    const noCh = mk(3, { mop: "Online Payment", mopRef: "55" });
    const split = mk(4, { mop: "Split", items: [{ desc: "Gospel Tract English", qty: 20, price: 3 }], payments: [{ method: "Cash", amount: 20 }, { method: "Online Payment", amount: 40, ref: "9", channel: "GoTyme" }] });
    const cash = mk(5, {});
    assert.equal(L.mopText(gc), "ONLINE PAYMENT - GCash REF # 689746");
    assert.equal(L.mopText(bdoNoRef), "Online Payment - BDO");
    assert.equal(L.mopText(noCh), "ONLINE PAYMENT REF # 55");
    assert.equal(L.mopText(split), "Cash 20.00 + ONLINE PAYMENT - GoTyme REF # 9 40.00");
    const ps = L.paymentSplit(L.flatten([gc, bdoNoRef, noCh, split, cash]));
    assert.deepEqual(ps.byChannel, { GCash: 30, BDO: 30, "": 30, GoTyme: 40 });
    assert.equal(ps.online, 130);
    const all = [gc, bdoNoRef, noCh, split, cash];
    assert.deepEqual(L.filterEntries(all, { mop: "channel:gcash" }).map(e => e.pr), [1]);
    assert.deepEqual(L.filterEntries(all, { mop: "channel:GoTyme" }).map(e => e.pr), [4]);
    assert.deepEqual(L.filterEntries(all, { mop: "Online Payment" }).map(e => e.pr), [1, 2, 3, 4]);
    assert.deepEqual(L.filterEntries(all, { q: "gcash" }).map(e => e.pr), [1]);
    assert.deepEqual(L.channelTotals(all).map(c => [c.channel, c.total]), [["GoTyme", 40], ["BDO", 30], ["GCash", 30], ["No channel", 30]]);
    assert.deepEqual(L.channelTotals([cash, noCh]), []);
    // the per-channel split is hidden: one online total, no channel rows in summaries, copy text or analytics
    assert.equal(L.SHOW_CHANNEL_TOTALS, false);
    assert.equal(L.bookletSummary(all).channels.length, 0);
    assert.equal(L.analytics(all, [], {}).channels.length, 0);
    assert.equal(L.analytics(all, [], {}).channelsNone, 0);
    const tsv = L.summaryTSV(L.bookletSummary(all));
    assert.ok(!/GCash|BDO|GoTyme|No channel/.test(tsv), "copy summary has no channel rows");
    assert.ok(/ONLINE PAYMENT\n/.test(tsv) && /\nTOTAL\t\t\t/.test(tsv));
    assert.equal(L.matchChannel(["GCash", "BDO"], " gcash "), "GCash");
    assert.equal(L.matchChannel(["GCash"], "Coins.ph"), "Coins.ph");
    // text round trip (export -> import)
    const sheet = ["DATE\tPR NUMBER\tBUYER\tSOLD ITEMS\tQTY\tUNIT PRICE\tTOTAL\tGRAND TOTAL\tMOP"];
    for (const e of all) L.flatten([e]).forEach((r, i) => sheet.push([r.first ? "09-13-2026" : "", r.first ? r.pr : "", r.first ? "A" : "", r.desc, r.qty, r.price, r.total, r.grand, r.first ? r.mop : ""].join("\t")));
    const back = L.parseSheet(sheet.join("\n")).entries;
    assert.equal(back.find(e => e.pr === 1).mopChannel, "GCash");
    assert.equal(back.find(e => e.pr === 1).mopRef, "689746");
    assert.equal(back.find(e => e.pr === 2).mopChannel, "BDO");
    assert.equal(back.find(e => e.pr === 2).mopRef, "");
    assert.equal(back.find(e => e.pr === 3).mopChannel, undefined);
    assert.equal(back.find(e => e.pr === 4).payments[1].channel, "GoTyme");
    assert.equal(back.find(e => e.pr === 4).payments[1].ref, "9");
}

// Version history
{
    const L = await import("./logic.js");
    const base = { id: "pr_7", pr: 7, date: "2026-09-13", buyer: "A", mop: "Cash", items: [{ desc: "Gospel Tract English", qty: 10, price: 3 }] };
    assert.deepEqual(L.diffEntries(null, base), ["Receipt created"]);
    assert.deepEqual(L.diffEntries(base, null), ["Receipt deleted"]);
    assert.deepEqual(L.diffEntries(base, { ...base }), []);
    const ed = { ...base, buyer: "B", mop: "Online Payment", mopChannel: "GCash", items: [{ desc: "Gospel Tract English", qty: 12, price: 3 }, { desc: "Bible", qty: 1, price: 100 }] };
    const d = L.diffEntries(base, ed);
    assert.ok(d.some(x => x.startsWith("Buyer: A")));
    assert.ok(d.some(x => x.startsWith("Payment:") && x.includes("GCash")));
    assert.ok(d.some(x => x.startsWith("Added 1 x Bible")));
    assert.ok(d.some(x => x.includes("Gospel Tract English: 10")));
    assert.ok(d.some(x => x.startsWith("Total:")));
    assert.ok(L.diffEntries(ed, { ...ed, items: [ed.items[0]] }).some(x => x.startsWith("Removed 1 x Bible")));
    // trimming keeps the newest 20 per PR
    const hist = [];
    for (let i = 1; i <= 25; i++) hist.push({ id: `7_${i}`, pr: 7, at: i, action: "edited", data: base });
    hist.push({ id: "8_1", pr: 8, at: 1, action: "added", data: base });
    const trim = L.versionsToTrim(hist, 7);
    assert.equal(trim.length, 5);
    assert.deepEqual(trim.sort(), ["7_1", "7_2", "7_3", "7_4", "7_5"]);
    assert.equal(L.versionsToTrim(hist, 8).length, 0);
    assert.equal(L.versionsForPr(hist, 7)[0].at, 25);
    // deleted PRs: newest version is a deletion and no receipt exists now
    const h2 = [{ id: "a", pr: 1, at: 1, action: "added" }, { id: "b", pr: 1, at: 2, action: "deleted" },
        { id: "c", pr: 2, at: 1, action: "deleted" }, { id: "d", pr: 2, at: 3, action: "restored" },
        { id: "e", pr: 3, at: 1, action: "deleted" }];
    assert.deepEqual(L.deletedPrs(h2, [{ pr: 3 }]).map(v => v.pr), [1]);
    assert.deepEqual(L.deletedPrs(h2, []).map(v => v.pr), [1, 3]);
}

// Date cascade
{
    const L = await import("./logic.js");
    const mk = (pr, date) => ({ id: "pr_" + pr, pr, date, items: [] });
    const all = [mk(42784, "2026-09-20"), mk(42785, "2026-09-13"), mk(42786, "2026-09-25"), mk(42787, "2026-09-20"), mk(42783, "2026-09-10"), mk(42801, "2026-09-01")];
    const r = L.cascadeDateTargets(all, mk(42784, "2026-09-20"));
    assert.deepEqual(r.change.map(e => e.pr), [42785, 42786]); // later in booklet, different date (even a newer one); not the same date, earlier PR or next booklet
    assert.deepEqual(r.skipped, []);
    const r2 = L.cascadeDateTargets(all, mk(42784, "2026-09-20"), pr => pr === 42786);
    assert.deepEqual(r2.change.map(e => e.pr), [42785]);
    assert.deepEqual(r2.skipped.map(e => e.pr), [42786]);
    assert.deepEqual(L.cascadeDateTargets(all, mk(42800, "2026-10-01")).change, []);
    assert.deepEqual(L.cascadeDateTargets(all, mk(42760, "2026-09-05")).change.map(e => e.pr), [42783, 42784, 42785, 42786, 42787]);
}

// Verification time
{
    const L = await import("./logic.js");
    const min = m => m * 60000, base = 1_700_000_000_000;
    assert.equal(L.formatDuration(45000), "45 s");
    assert.equal(L.formatDuration(min(23)), "23 min");
    assert.equal(L.formatDuration(min(72)), "1 h 12 min");
    assert.equal(L.formatDuration(min(120)), "2 h");
    assert.equal(L.formatDuration(0), "0 s");
    // one sitting: gaps added up
    const a = L.verificationStats([base, base + min(1), base + min(3), base + min(4)].reverse());
    assert.equal(a.ms, min(4)); assert.equal(a.spanMs, min(4)); assert.equal(a.breakMs, 0); assert.equal(a.approx, false); assert.equal(a.checks, 4);
    // a long break is not counted
    const b = L.verificationStats([base, base + min(2), base + min(4), base + min(604), base + min(606), base + min(608)]);
    assert.equal(b.ms, min(8)); assert.equal(b.spanMs, min(608)); assert.equal(b.breakMs, min(600)); assert.equal(b.approx, true);
    // gap exactly 5 min still counts as work, 5 min + 1 s is a break
    assert.equal(L.verificationStats([base, base + min(5)]).ms, min(5));
    assert.equal(L.verificationStats([base, base + min(5) + 1000]).ms, 0);
    // fewer than 2 checks: approximate, no time
    assert.equal(L.verificationStats([base]).approx, true); assert.equal(L.verificationStats([base]).ms, 0);
    assert.equal(L.verificationStats([]).checks, 0);
    assert.equal(L.verificationStats([undefined, null, base, base + 1000]).checks, 2);
    // per booklet + overview over booklets that are fully checked
    const mk = (pr, at) => ({ id: "pr_" + pr, pr, date: "2026-09-13", items: [], ...(at ? { checkedAt: at } : {}) });
    const es = [mk(42751, base), mk(42752, base + min(2)), mk(42753, base + min(4)),
        mk(42801, base), mk(42802, base + min(10)), mk(42803, undefined)];
    assert.equal(L.bookletVerification(es, 42751).ms, min(4));
    assert.equal(L.bookletVerification(es, 42801).ms, 0); // 10 min gap = a break
    const o = L.verificationOverview(es);
    assert.equal(o.count, 1); assert.equal(o.avgMs, min(4)); assert.equal(o.fastest.start, 42751);
    assert.equal(L.verificationOverview([mk(42751, base)]).count, 0);
    assert.equal(L.analytics(es, [], {}).verification.count, 1);
}

// Bank names: METRO BANK -> Metrobank (typed, split payment label, imported sheet)
assert.equal(normBank(' METRO BANK '), 'Metrobank');
assert.equal(normBank('Metro  Bank'), 'Metrobank');
assert.equal(normBank('metrobank'), 'Metrobank');
assert.equal(normBank('BDO'), 'BDO');
assert.equal(normBank(undefined), '');
{
    const s = parseSheet('9/20/2026\t7\tAna\tReal Talk\t2\t25\t50.00\t50.00\tBANK TRANSFER - METRO BANK REF # 123');
    assert.equal(s.entries[0].mopBank, 'Metrobank', 'import normalizes METRO BANK');
}

// Review: a receipt saved after it was checked has to be checked again
{
    const t0 = 1700000000000;
    assert.equal(changedSinceCheck({ checkedAt: t0, updatedAt: t0 + 5 }), true);
    assert.equal(changedSinceCheck({ checkedAt: t0, updatedAt: t0 - 5 }), false);
    assert.equal(changedSinceCheck({ checkedAt: t0 }), false, 'no updatedAt: still checked');
    assert.equal(changedSinceCheck({ updatedAt: t0 }), false, 'never checked is not "reopened"');
    const mk = (pr, o) => ({ id: 'pr_' + pr, pr, date: '2026-10-04', buyer: 'A', mop: 'Cash', items: [{ desc: 'Real Talk', qty: 1, price: 25 }], ...o });
    const es = [mk(60001, { checkedAt: t0, updatedAt: t0 - 1 }), mk(60002, { checkedAt: t0, updatedAt: t0 + 9 })];
    const seq = reviewSequence(es, [], 60001);
    assert.equal(seq[0].checked, true);
    assert.equal(seq[1].checked, false, 'edited after check = not checked');
    assert.equal(seq[1].reopened, true);
    const pg = reviewProgress(seq);
    assert.equal(pg.checked + '|' + pg.unchecked + '|' + pg.reopened + '|' + pg.done, '1|1|1|false');
}

// Booklet summary: "Verified on" appears only when every receipt is checked
{
    const { verifiedOn, buildSummaryWorkbook } = await import('./export.js');
    const { createRequire } = await import('node:module');
    const ExcelJS = createRequire(import.meta.url)('./vendor/exceljs.min.js');
    const day = new Date(2026, 9, 5, 10).getTime();
    const mk = (pr, o) => ({ id: 'pr_' + pr, pr, date: '2026-10-04', buyer: 'A', mop: 'Cash', items: [{ desc: 'Real Talk', qty: 1, price: 25 }], ...o });
    const done = [mk(60001, { checkedAt: day }), mk(60002, { checkedAt: day + 1000 })];
    assert.equal(verifiedOn(done), '10/5/2026');
    assert.equal(verifiedOn([done[0], mk(60003, {})]), '', 'one unchecked: no verified date');
    assert.equal(verifiedOn([]), '');
    const sOf = es => ({ ...bookletSummary(es), ...markSummary([], 60001), firstPr: 60001, lastPr: 60050 });
    const text = es => { let s = ''; buildSummaryWorkbook(ExcelJS, sOf(es), es, [], 'Y').getWorksheet('PR Booklet').eachRow(r => r.eachCell(c => { s += ' ' + c.value; })); return s; };
    assert.equal(text(done).includes('Verified on: 10/5/2026'), true, 'Excel shows the verified date');
    assert.equal(text([done[0], mk(60003, {})]).includes('Verified on'), false);
}

// Pasted sheet with 2-digit year dates, "INVOICE REF #: n" and CANCELLED rows
{
    const r = parseSheet('10-25-26\t57751\tRicky\tGraduation fee\t1\t1,300.00\t1,300.00\t1,300.00\t\n10-25-26\t57752\tShaira\tGraduation fee\t1\t1,300.00\t1,300.00\t2,600.00\tINVOICE REF #: 38816\n\t\tJustine\tGraduation fee\t1\t1,300.00\t1,300.00\t3,900.00\t\n10-25-26\t57799\tCANCELLED\tGraduation fee\t\t1,300.00\t0.00\t3,900.00\t\n\t57800\tCANCELLED\tGraduation fee\t\t1,300.00\t0.00\t3,900.00');
    assert.equal(r.entries.length, 2, 'two real receipts imported');
    assert.equal(r.entries[0].date, '2026-10-25', '2-digit year');
    assert.equal(r.entries[1].mop + '|' + r.entries[1].mopRef + '|' + r.entries[1].items.length, 'Invoice|38816|2', 'ref without colon, continuation row');
    assert.equal(r.marks.map(m => m.pr + m.status).join(','), '57799void,57800void', 'CANCELLED = void');
}
// Dropped rows come back with the reason
{
    const r = parseSheet('25 Oct 2026\t57751\tRicky\tGraduation fee\t1\t1,300.00\t1,300.00\t1,300.00\t\n\t\tJustine\tGraduation fee\t1\t1,300.00\t1,300.00\t2,600.00\t\n10-25-2026\t57752\tA\tGraduation fee\tx\t1,300.00');
    assert.equal(r.entries.length, 0);
    assert.equal(r.problems.length, 3, 'every dropped row is explained');
    assert.equal(/date "25 Oct 2026" not understood/.test(r.problems[0].why), true, r.problems[0].why);
    assert.equal(/no receipt above/.test(r.problems[1].why), true, r.problems[1].why);
    assert.equal(/quantity "x"/.test(r.problems[2].why), true, r.problems[2].why);
}
// Duplicate receipt warning
{
    const { findDuplicate } = await import('./logic.js');
    const it = [{ desc: 'GLC Graduation Fee', qty: 1, price: 1300 }];
    const es = [{ pr: 100, buyer: 'Ana  Cruz', items: it }, { pr: 101, buyer: 'Anonymous', items: it }];
    assert.equal(findDuplicate(es, { pr: 105, buyer: 'ana cruz', items: it })?.pr, 100, 'same buyer, items, amount nearby');
    assert.equal(findDuplicate(es, { pr: 105, buyer: 'Ana Cruz', items: [{ desc: 'GLC Graduation Fee', qty: 2, price: 1300 }] }), null, 'different qty');
    assert.equal(findDuplicate(es, { pr: 300, buyer: 'Ana Cruz', items: it }), null, 'too far away');
    assert.equal(findDuplicate(es, { pr: 105, buyer: 'Anonymous', items: it }), null, 'anonymous never matches');
    assert.equal(findDuplicate(es, { pr: 100, buyer: 'Ana Cruz', items: it }), null, 'not itself');
}
// Channel names: one spelling, icons
{
    const L = await import('./logic.js');
    assert.equal(L.matchChannel(['GoTyme'], 'go tyme'), 'GoTyme', 'spaces and capitals ignored');
    assert.equal(L.matchChannel([], 'METRO BANK'), 'Metrobank');
    assert.equal(L.matchChannel(['My Wallet'], 'my wallet'), 'My Wallet', 'custom channel matches the list');
    assert.equal(L.matchChannel([], 'Brand New'), 'Brand New', 'unknown channels stay as typed');
    assert.equal(L.dedupeChannels(['GCash', 'GoTyme', 'landbank', 'go tyme', 'sea bank', 'METRO BANK', 'gcash', 'My Wallet']).join(','), 'GCash,GoTyme,Landbank,Sea Bank,Metrobank,My Wallet');
    assert.equal(L.channelIcon('GCash') + L.channelIcon('Union Bank') + L.channelIcon('InstaPay') + L.channelIcon('Whatever'), '\u{1F4F1}\u{1F3E6}\u{1F501}\u{1F4B3}');
    const mk = (pr, ch) => ({ id: 'pr_' + pr, pr, date: '2026-10-04', buyer: 'A', mop: 'Online Payment', mopChannel: ch, mopRef: '1', items: [{ desc: 'X', qty: 1, price: 100 }] });
    const sp = paymentSplit(flatten([mk(1, 'GoTyme'), mk(2, 'go tyme')]));
    assert.equal(JSON.stringify(sp.byChannel), '{"GoTyme":200}', 'two spellings are one channel in the totals');
    assert.equal(filterEntries([mk(1, 'GoTyme'), mk(2, 'go tyme')], { mop: 'channel:GoTyme' }).length, 2, 'channel filter matches both spellings');
}
// Others payment mode: own bucket, reason in remarks, own totals line
{
    const { buildSummaryWorkbook } = await import('./export.js');
    const { createRequire } = await import('node:module');
    const ExcelJS = createRequire(import.meta.url)('./vendor/exceljs.min.js');
    const mk = (pr, mop, extra = {}) => ({ id: 'pr_' + pr, pr, date: '2026-10-04', buyer: 'A', mop, mopRef: '', items: [{ desc: 'Real Talk', qty: 2, price: 25 }], ...extra });
    const es = [mk(61001, 'Cash'), mk(61002, 'Online Payment', { mopChannel: 'GCash' }), mk(61003, 'Others', { remarks: 'Paid by check from the parish' })];
    const sp = paymentSplit(flatten(es));
    assert.equal(sp.cash + '|' + sp.online + '|' + sp.others, '50|50|50', 'Others is its own bucket');
    assert.equal(sp.byChannel[''] || 0, 0, 'Others is not an online channel');
    const s = { ...bookletSummary(es), ...markSummary([], 61001), firstPr: 61001, lastPr: 61050 };
    assert.equal(s.others.total + '|' + s.others.rows.length, '50|1');
    assert.equal(s.online.total, 50, 'Online does not include Others');
    assert.equal(summaryTSV(s).includes('OTHERS'), true, 'TSV has an OTHERS block');
    assert.equal(summaryTSV({ ...bookletSummary([es[0]]), ...markSummary([], 61001), firstPr: 61001, lastPr: 61050 }).includes('OTHERS'), false, 'no Others block when unused');
    // filter
    assert.equal(filterEntries(es, { mop: 'Online Payment' }).map(e => e.pr).join(','), '61002', 'Online filter excludes Others');
    assert.equal(filterEntries(es, { mop: 'Others' }).map(e => e.pr).join(','), '61003');
    // sales summary total keeps every peso
    const wk = salesSummary(es, 'month')[0];
    assert.equal(wk.total + '|' + wk.others, '150|50');
    // Excel: totals line and the reason cell
    const wb = buildSummaryWorkbook(ExcelJS, s, es, [], 'Y');
    let all = ''; wb.getWorksheet('PR Booklet').eachRow(r => r.eachCell(c => { all += ' | ' + c.value; }));
    assert.equal(all.includes('| Others'), true, 'Excel totals have an Others line');
    assert.equal(all.includes('OTHERS\nNote: Paid by check from the parish'), true, 'reason is the second line of the MOP cell');
    let top = ''; wb.getWorksheet('TOP Sheet').eachRow(r => r.eachCell(c => { top += ' | ' + c.value; }));
    assert.equal(top.includes('| OTHERS'), true, 'TOP sheet has an OTHERS band');
    assert.equal(top.includes('Real Talk (Note: Paid by check from the parish)'), true, 'TOP sheet has the note beside the item');
    { const ws = wb.getWorksheet('TOP Sheet'); let wrapped = false; ws.eachRow(r => { const c = r.getCell(1); if (String(c.value).includes('(Note:') && c.alignment && c.alignment.wrapText) wrapped = true; }); assert.equal(wrapped, true, 'the noted item cell wraps'); }
    assert.equal(summaryTSV(s).includes('Real Talk (Note: Paid by check from the parish)'), true, 'TSV has the note beside the item');
    assert.equal(bookletSummary([...es, mk(61004, 'Others', { remarks: 'Gift' })]).others.rows.length, 2, 'each noted Others receipt is its own row');
    // totals without Others are unchanged
    const wb0 = buildSummaryWorkbook(ExcelJS, { ...bookletSummary([es[0], es[1]]), ...markSummary([], 61001), firstPr: 61001, lastPr: 61050 }, [es[0], es[1]], [], 'Y');
    let all0 = ''; wb0.getWorksheet('PR Booklet').eachRow(r => r.eachCell(c => { all0 += ' | ' + c.value; }));
    assert.equal(all0.includes('| Others'), false);
    // import: exported two-line cell and the old "OTHERS REF # note"
    const back = parseSheet('10/4/2026\t61003\tA\tReal Talk\t2\t25\t50.00\t50.00\t"OTHERS\nNote: Paid by check from the parish"').entries[0];
    assert.equal(back.mop + '|' + back.remarks + '|' + back.mopRef, 'Others|Paid by check from the parish|', 'import reads the reason');
    const old = parseSheet('10/4/2026\t61004\tA\tReal Talk\t2\t25\t50.00\t50.00\tOTHERS REF # donated item').entries[0];
    assert.equal(old.mop + '|' + old.remarks + '|' + old.mopRef, 'Others|donated item|', 'old Others reference becomes the reason');
}

// ---- Consolidated XLSX: Summary tab + one tab per booklet (TOP sheet over the booklet log), cut to the listed ranges ----
if (typeof process !== "undefined" && process.versions && process.versions.node) {
    const { buildConsolidatedWorkbook } = await import("./export.js");
    const { cutRange } = await import("./logic.js");
    const { createRequire } = await import("node:module");
    const ExcelJS = createRequire(import.meta.url)("./vendor/exceljs.min.js");
    const round2 = n => Math.round(n * 100) / 100;
    const allEntries = [
        { id: "a", pr: 57901, date: "2026-11-02", buyer: "A", mop: "Cash", mopRef: "", items: [{ desc: "Real Talk", qty: 3, price: 25 }] },
        { id: "b", pr: 57902, date: "2026-11-02", buyer: "B", mop: "GCash", mopRef: "123", items: [{ desc: "Real Talk", qty: 2, price: 25 }, { desc: "Accountability Card", qty: 4, price: 2 }] },
        { id: "c", pr: 57904, date: "2026-11-03", buyer: "C", mop: "Split", mopRef: "", payments: [{ method: "Cash", amount: 30 }, { method: "GCash", amount: 20, ref: "9" }], items: [{ desc: "Real Talk", qty: 2, price: 25 }], checkedAt: 1 },
        { id: "d", pr: 57851, date: "2026-10-30", buyer: "D", mop: "Cash", mopRef: "", items: [{ desc: "Accountability Card", qty: 10, price: 2 }] },
        { id: "e", pr: 57895, date: "2026-10-31", buyer: "E", mop: "Cash", mopRef: "", items: [{ desc: "Real Talk", qty: 1, price: 25 }] }, // outside 57851-57890
    ];
    const allMarks = [{ pr: 57903, status: "void" }, { pr: 57899, status: "unused" }];
    const mk = ([from, to]) => {
        const cut = cutRange(allEntries, allMarks, from, to);
        const start = Math.floor((from - 1) / 50) * 50 + 1;
        const counts = [{ value: 100, kind: "", count: 2, amount: 200 }];
        return { bookEntries: cut.entries, counts, s: { ...bookletSummary(cut.entries), ...markSummary(cut.marks, start), firstPr: from, lastPr: to } };
    };
    const b1 = mk([57901, 57950]), b2 = mk([57851, 57890]); // the given order is kept (57901 before 57851)
    assert.equal(b2.bookEntries.length + "|" + b2.s.unused.length, "1|0", "cut drops receipts and marks outside the range");
    const wb = buildConsolidatedWorkbook(ExcelJS, [b1, b2]);
    assert.equal(wb.worksheets.map(w => w.name).join(","), "Summary,57901-57950,57851-57890", "Summary first, then one tab per range, in the given order");
    const val = c => (c && c.value && typeof c.value === "object" && "result" in c.value) ? c.value.result : (c ? c.value : null);
    const sm = wb.getWorksheet("Summary");
    assert.equal(sm.getCell("A2").value + "|" + sm.getCell("A3").value, "57901-57950|57851-57890");
    const cash = round2(b1.s.cash.total + b2.s.cash.total), online = round2(b1.s.online.total + b2.s.online.total);
    assert.equal(val(sm.getCell("C4")) + "|" + val(sm.getCell("D4")), cash + "|" + online, "summary footer totals");
    assert.equal(val(sm.getCell("E4")), round2(cash + online), "total sales");
    assert.equal(sm.getCell("G2").value, 1, "void count");
    // every booklet tab: TOP sheet first (PR No. line, CASH band), the booklet log after it, with the same totals
    for (const [name, b] of [["57901-57950", b1], ["57851-57890", b2]]) {
        const ws = wb.getWorksheet(name);
        assert.equal(ws.getCell("A1").value, `PR No.: ${name}`, name + " TOP sheet header");
        assert.equal(ws.getCell("A3").value, "CASH", name + " TOP sheet starts with CASH");
        assert.equal(ws.getCell("A3").isMerged, true, "band row merged");
        let log = 0, tops = [], salesLine = null, cashLine = null, counted = null, lineSum = 0;
        ws.eachRow((r, n) => {
            const a = r.getCell(1).value;
            if (a === "DATE") log = n;
            if (!log && a === "TOTAL") tops.push(val(r.getCell(7)));
            if (log && n > log && typeof r.getCell(7).value === "number" && r.getCell(2).value !== "Cash Sales") lineSum = round2(lineSum + r.getCell(7).value);
            if (a === "Cash Sales") cashLine = val(r.getCell(4));
            if (a === "Total Sales") salesLine = val(r.getCell(4));
            if (r.getCell(6).value === "TOTAL COUNTED") counted = val(r.getCell(8));
        });
        assert.equal(log > 0, true, name + " has the booklet log below the TOP sheet");
        assert.equal(tops[0], b.s.cash.total, name + " TOP sheet cash total");
        assert.equal(cashLine, b.s.cash.total, name + " log cash total equals TOP sheet");
        assert.equal(salesLine, round2(b.s.cash.total + b.s.online.total), name + " total sales");
        assert.equal(counted, 200, name + " cash count included");
        const labels = []; ws.eachRow(r => labels.push(String(r.getCell(1).value || "")));
        assert.equal(["Prepared By: Ynah Orgasan", "Checked By:", "Received By:"].every(l => labels.includes(l)), true, name + " signature lines");
    }
    assert.equal(wb.getWorksheet("57901-57950").getCell("A1").value !== null, true);
    console.log("consolidated export tests passed");
}
