import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function formatCurrency(amount, symbol = '₹') {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCurrencyPlain(amount, symbol = 'Rs.') {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${symbol} ${safe.toFixed(2)}`;
}

export function formatNumber(val, decimals = 2) {
  const num = Number(val || 0);
  return (Number.isFinite(num) ? num : 0).toFixed(decimals);
}

export function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(dateISO, days) {
  const [y, m, d] = String(dateISO).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

/**
 * Exact live JS preview matching backend calculation:
 * Amount = Rate * FAT * Quantity / 10 (or PER_LITRE_STEP)
 */
export function calculateMilkAmountPreview({
  rate,
  fat,
  quantity,
  calculationMethod = 'RATE_FAT_QTY_DIV_10',
  bonusPerLitre = 0,
  penaltyPerLitre = 0,
}) {
  const r = Number(rate || 0);
  const f = Number(fat || 0);
  const q = Number(quantity || 0);
  if (!Number.isFinite(r) || !Number.isFinite(f) || !Number.isFinite(q) || r <= 0 || q <= 0) {
    return 0;
  }
  const base = calculationMethod === 'PER_LITRE_STEP' ? r * q : (r * f * q) / 10;
  const adj = (Number(bonusPerLitre || 0) - Number(penaltyPerLitre || 0)) * q;
  const total = Math.max(0, base + adj);
  return Math.round((total + 1e-9) * 100) / 100;
}

export function exportDailyReportExcel({ rows, summary, filename = 'daily-buffalo-milk-report.xlsx' }) {
  const sheetData = rows.map((r) => ({
    Date: formatDisplayDate(r.collection_date),
    'Farmer Code': r.farmer_code,
    'Farmer Name': r.farmer_name,
    Village: r.village,
    'Morning Litres': Number(r.morning_litres).toFixed(2),
    'Morning FAT': Number(r.morning_fat).toFixed(2),
    'Morning Amount (INR)': Number(r.morning_amount).toFixed(2),
    'Evening Litres': Number(r.evening_litres).toFixed(2),
    'Evening FAT': Number(r.evening_fat).toFixed(2),
    'Evening Amount (INR)': Number(r.evening_amount).toFixed(2),
    'Total Litres': Number(r.total_litres).toFixed(2),
    'Total Amount (INR)': Number(r.total_amount).toFixed(2),
  }));

  sheetData.push({
    Date: 'TOTAL',
    'Farmer Code': '',
    'Farmer Name': `${summary.rowCount} Records`,
    Village: '',
    'Morning Litres': Number(summary.totalMorningLitres).toFixed(2),
    'Morning FAT': '',
    'Morning Amount (INR)': Number(summary.totalMorningAmount).toFixed(2),
    'Evening Litres': Number(summary.totalEveningLitres).toFixed(2),
    'Evening FAT': '',
    'Evening Amount (INR)': Number(summary.totalEveningAmount).toFixed(2),
    'Total Litres': Number(summary.totalLitres).toFixed(2),
    'Total Amount (INR)': Number(summary.totalAmount).toFixed(2),
  });

  const ws = XLSX.utils.json_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Milk Report');
  XLSX.writeFile(wb, filename);
}

export function exportDailyReportPDF({ dairy, rows, summary, subtitle = '' }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(255, 153, 51);
  doc.rect(0, 0, 297, 4, 'F');
  doc.setFillColor(19, 136, 8);
  doc.rect(0, 4, 297, 2, 'F');

  doc.setFontSize(15);
  doc.setTextColor(37, 37, 37);
  doc.text(dairy?.dairyName || 'Village Buffalo Dairy', 14, 15);
  doc.setFontSize(10);
  doc.setTextColor(115, 115, 115);
  doc.text(`Daily Farmer-Wise Buffalo Milk Collection Report ${subtitle ? `• ${subtitle}` : ''}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [[
      'Date', 'Code', 'Farmer Name', 'M. Litres', 'M. FAT', 'M. Amt',
      'E. Litres', 'E. FAT', 'E. Amt', 'Total L', 'Total Amt'
    ]],
    body: rows.map((r) => [
      formatDisplayDate(r.collection_date),
      r.farmer_code,
      r.farmer_name,
      Number(r.morning_litres).toFixed(2),
      Number(r.morning_fat).toFixed(2),
      formatCurrencyPlain(r.morning_amount),
      Number(r.evening_litres).toFixed(2),
      Number(r.evening_fat).toFixed(2),
      formatCurrencyPlain(r.evening_amount),
      Number(r.total_litres).toFixed(2),
      formatCurrencyPlain(r.total_amount),
    ]),
    foot: [[
      'TOTAL', '', `${summary.rowCount} Entries`,
      Number(summary.totalMorningLitres).toFixed(2), '', formatCurrencyPlain(summary.totalMorningAmount),
      Number(summary.totalEveningLitres).toFixed(2), '', formatCurrencyPlain(summary.totalEveningAmount),
      Number(summary.totalLitres).toFixed(2), formatCurrencyPlain(summary.totalAmount),
    ]],
    headStyles: { fillColor: [19, 136, 8], textColor: 255 },
    footStyles: { fillColor: [255, 244, 232], textColor: [37, 37, 37], fontStyle: 'bold' },
    styles: { fontSize: 8.5 },
  });

  doc.save(`daily-milk-report-${getTodayISO()}.pdf`);
}

export function exportDailyReceiptPDF(receipt) {
  const isThermal = (receipt.layout_format || '80MM') === '80MM';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isThermal ? [80, 160] : 'a5',
  });
  const width = isThermal ? 80 : 148;
  const margin = isThermal ? 6 : 12;

  doc.setFillColor(255, 153, 51);
  doc.rect(0, 0, width, 2.5, 'F');
  doc.setFillColor(19, 136, 8);
  doc.rect(0, 2.5, width, 1.5, 'F');

  let y = 10;
  doc.setFontSize(isThermal ? 11 : 14);
  doc.setTextColor(37, 37, 37);
  doc.text(receipt.dairy_name || 'Village Buffalo Dairy', width / 2, y, { align: 'center' });
  y += 5;

  doc.setFontSize(isThermal ? 8 : 9.5);
  doc.setTextColor(115, 115, 115);
  doc.text(`${receipt.dairy_village || ''}, ${receipt.dairy_district || ''} | Ph: ${receipt.dairy_contact || ''}`, width / 2, y, { align: 'center' });
  y += 6;

  doc.setDrawColor(232, 232, 232);
  doc.line(margin, y, width - margin, y);
  y += 5;

  doc.setTextColor(37, 37, 37);
  doc.setFontSize(isThermal ? 8.5 : 10);
  const lines = [
    ['Receipt No:', receipt.receipt_number],
    ['Date:', formatDisplayDate(receipt.receipt_date)],
    ['Farmer:', `${receipt.farmer_name} (${receipt.farmer_code})`],
    ['Mobile:', receipt.farmer_mobile || '—'],
    ['Milk Type:', 'Buffalo'],
    ['Shift:', receipt.shift],
    ['Quantity:', `${Number(receipt.quantity_litres).toFixed(2)} Litres`],
    ['FAT:', `${Number(receipt.fat || 0).toFixed(2)} %`],
  ];
  if (receipt.snf !== null && receipt.snf !== undefined) {
    lines.push(['SNF:', `${Number(receipt.snf).toFixed(2)} %`]);
  }
  if (receipt.cnf !== null && receipt.cnf !== undefined) {
    lines.push(['CNF:', `${Number(receipt.cnf).toFixed(2)} %`]);
  }
  lines.push(['Rate:', formatCurrencyPlain(receipt.rate)]);

  lines.forEach(([k, v]) => {
    doc.text(String(k), margin, y);
    doc.text(String(v), width - margin, y, { align: 'right' });
    y += isThermal ? 5 : 6;
  });

  y += 2;
  doc.setFillColor(237, 247, 236);
  doc.rect(margin, y - 4, width - margin * 2, 10, 'F');
  doc.setFontSize(isThermal ? 10 : 12);
  doc.setTextColor(19, 136, 8);
  doc.text('TOTAL AMOUNT:', margin + 2, y + 2);
  doc.text(formatCurrencyPlain(receipt.total_amount), width - margin - 2, y + 2, { align: 'right' });
  y += 12;

  doc.setFontSize(8);
  doc.setTextColor(115, 115, 115);
  doc.text(`Manager: ${receipt.manager_name || 'Milk Manager'}`, margin, y);
  y += 5;
  doc.text(receipt.receipt_footer || 'Pure Village Buffalo Milk', width / 2, y, { align: 'center' });

  doc.save(`${receipt.receipt_number}.pdf`);
}

export function exportTenDayReceiptPDF(receipt) {
  const snap = receipt.snapshot;
  if (!snap) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(255, 153, 51);
  doc.rect(0, 0, 210, 4, 'F');
  doc.setFillColor(19, 136, 8);
  doc.rect(0, 4, 210, 2, 'F');

  doc.setFontSize(16);
  doc.setTextColor(37, 37, 37);
  doc.text(receipt.dairy_name || 'Village Buffalo Dairy', 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(115, 115, 115);
  doc.text(
    `${receipt.dairy_village || ''}, ${receipt.dairy_district || ''} | Contact: ${receipt.dairy_contact || ''}`,
    14,
    22
  );
  doc.text(
    `10-Day Combined Receipt: ${receipt.receipt_number} | Period: ${formatDisplayDate(snap.period.startDate)} to ${formatDisplayDate(snap.period.endDate)}`,
    14,
    28
  );

  doc.setTextColor(37, 37, 37);
  doc.text(
    `Farmer: ${snap.farmer.full_name} (${snap.farmer.farmer_code}) | Mobile: ${snap.farmer.mobile_number}`,
    14,
    35
  );

  autoTable(doc, {
    startY: 40,
    head: [['Date', 'Morning (L)', 'Morning Amt', 'Evening (L)', 'Evening Amt', 'Daily Total']],
    body: snap.dailyRows.map((d) => [
      formatDisplayDate(d.date),
      Number(d.morningQuantity).toFixed(2),
      formatCurrencyPlain(d.morningAmount),
      Number(d.eveningQuantity).toFixed(2),
      formatCurrencyPlain(d.eveningAmount),
      formatCurrencyPlain(d.dailyTotalAmount),
    ]),
    headStyles: { fillColor: [255, 153, 51], textColor: 255 },
    styles: { fontSize: 9 },
  });

  const finalY = doc.lastAutoTable.finalY + 8;
  const s = snap.summary;
  autoTable(doc, {
    startY: finalY,
    body: [
      ['Total Morning Litres', `${Number(s.totalMorningLitres).toFixed(2)} L`, 'Morning Amount', formatCurrencyPlain(s.totalMorningAmount)],
      ['Total Evening Litres', `${Number(s.totalEveningLitres).toFixed(2)} L`, 'Evening Amount', formatCurrencyPlain(s.totalEveningAmount)],
      ['Total Milk Supplied', `${Number(s.totalMilk).toFixed(2)} L`, 'Total 10-Day Milk Amount', formatCurrencyPlain(s.totalTenDayAmount)],
      ['Previous Balance', formatCurrencyPlain(s.previousBalance), 'Payments Received', formatCurrencyPlain(s.paymentsReceived)],
      ['Product / Feed Credits', formatCurrencyPlain(s.periodProductAmount), 'Remaining Balance', formatCurrencyPlain(s.remainingBalance)],
    ],
    styles: { fontSize: 9.5 },
    theme: 'grid',
  });

  doc.save(`${receipt.receipt_number}.pdf`);
}

export function exportBillPDF(billPayload) {
  const { bill, collections = [] } = billPayload;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(255, 153, 51);
  doc.rect(0, 0, 210, 4, 'F');
  doc.setFillColor(19, 136, 8);
  doc.rect(0, 4, 210, 2, 'F');

  doc.setFontSize(16);
  doc.setTextColor(37, 37, 37);
  doc.text(bill.dairy_name || 'Village Buffalo Dairy', 14, 16);
  doc.setFontSize(10);
  doc.setTextColor(115, 115, 115);
  doc.text(`${bill.dairy_village}, ${bill.dairy_district} | Contact: ${bill.dairy_contact}`, 14, 22);
  doc.text(
    `Bill No: ${bill.bill_number} (${bill.billing_period}) | Period: ${formatDisplayDate(bill.period_start)} to ${formatDisplayDate(bill.period_end)}`,
    14,
    28
  );

  doc.setTextColor(37, 37, 37);
  doc.text(`Farmer: ${bill.farmer_name} (${bill.farmer_code}) | Mobile: ${bill.mobile_number}`, 14, 35);

  autoTable(doc, {
    startY: 41,
    head: [['Settlement Line Item', 'Amount']],
    body: [
      ['Previous Balance', formatCurrencyPlain(bill.previous_balance)],
      [`Buffalo Milk Supplied (${Number(bill.total_milk_litres).toFixed(2)} L)`, formatCurrencyPlain(bill.milk_amount)],
      ['Other Charges / Bonus', formatCurrencyPlain(bill.other_charges)],
      ['Product / Cattle Feed Credit (-)', formatCurrencyPlain(bill.product_amount)],
      ['Payments Received (-)', formatCurrencyPlain(bill.payments_received)],
      ['Remaining Payable Balance', formatCurrencyPlain(bill.remaining_balance)],
    ],
    headStyles: { fillColor: [19, 136, 8], textColor: 255 },
    styles: { fontSize: 10 },
  });

  if (collections.length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 8,
      head: [['Date', 'Shift', 'Litres', 'FAT %', 'Rate', 'Amount']],
      body: collections.map((c) => [
        formatDisplayDate(c.collection_date),
        c.shift,
        Number(c.quantity_litres).toFixed(2),
        Number(c.fat).toFixed(2),
        formatCurrencyPlain(c.rate),
        formatCurrencyPlain(c.total_amount),
      ]),
      headStyles: { fillColor: [255, 153, 51], textColor: 255 },
      styles: { fontSize: 8.5 },
    });
  }

  doc.save(`${bill.bill_number}.pdf`);
}
