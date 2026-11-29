/**
 * PK Christmas 2026 — admin-reports.js
 * เมนู "รายงานและส่งออกเอกสาร" (ข้อ 26): ตัวกรอง → ดูตัวอย่าง → ส่งออกไฟล์จริง
 *   Excel (.xlsx) = SheetJS · Word (.docx) = docx.js · PDF = Google Docs (Server, ฟอนต์ Sarabun) · พิมพ์ = Print Preview A4
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, toast, showApiError, loading, errorState, withBusy, adminStructure } = A;
  const S = { catalog: [], comps: [], levels: [], judges: [], f: { reportType: 'registrations', excelMode: 'sheets' }, data: null };
  const SCORE_TYPES = ['judges', 'judgeForm', 'scoresByJudge', 'scoresByCriterion', 'scoreTotals', 'scoresByGrade', 'ranking'];

  async function viewReports() {
    loading();
    try {
      const [cat, comps, levels, judges] = await Promise.all([PKApi.post('getReportCatalog'), PKApi.post('getAdminCompetitions', { includeArchived: true }), adminStructure(),
        PKApi.post('getAdminJudges').catch(() => ({ judges: [] }))]);
      S.catalog = cat; S.comps = comps; S.levels = levels; S.judges = judges.judges || [];
    } catch (err) { return errorState(err, viewReports); }
    render();
  }

  function render() {
    const f = S.f;
    const comp = S.comps.find((c) => c.competitionId === f.competitionId);
    const grades = S.levels.flatMap((l) => l.grades);
    const rooms = f.gradeId ? (grades.find((g) => g.gradeId === f.gradeId) || { classrooms: [] }).classrooms : [];
    const isScore = SCORE_TYPES.includes(f.reportType);
    const sel = (name, opts, label) => `<div class="form-group"><label class="form-label">${label}</label><select class="form-control" name="${name}">${opts}</select></div>`;
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur || '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    A.view().innerHTML = `
      <section class="panel"><div class="panel-head"><h2>เลือกรายงานและตัวกรอง</h2></div><form class="panel-body" id="rf"><div class="form-grid">
        ${sel('reportType', S.catalog.map((c) => opt(c.reportType, c.nameTH, f.reportType)).join(''), 'ประเภทเอกสาร')}
        ${sel('competitionId', opt('', 'ทุกรายการ', f.competitionId) + S.comps.map((c) => opt(c.competitionId, c.nameTH, f.competitionId)).join(''), 'รายการแข่งขัน')}
        ${sel('divisionId', opt('', 'ทุกช่วงชั้น', f.divisionId) + (comp ? comp.divisions.map((d) => opt(d.divisionId, d.educationLevelNameTH, f.divisionId)).join('') : ''), 'ช่วงชั้นของรายการ')}
        ${sel('educationLevelId', opt('', 'ม.ต้น และ ม.ปลาย', f.educationLevelId) + S.levels.map((l) => opt(l.educationLevelId, l.nameTH, f.educationLevelId)).join(''), 'ช่วงชั้น (รวมทุกรายการ)')}
        ${sel('gradeId', opt('', 'ทุกระดับชั้น', f.gradeId) + grades.map((g) => opt(g.gradeId, g.gradeName, f.gradeId)).join(''), 'ระดับชั้น')}
        ${sel('classroomId', opt('', 'ทุกห้อง', f.classroomId) + rooms.map((r) => opt(r.classroomId, r.classroomName, f.classroomId)).join(''), 'ห้องเรียน')}
        ${isScore ? '' : sel('competitionType', opt('', 'เดี่ยวและทีม', f.competitionType) + opt('individual', 'ประเภทเดี่ยว', f.competitionType) + opt('team', 'ประเภททีม', f.competitionType), 'ประเภท')}
        ${isScore ? '' : sel('status', opt('', 'ทุกสถานะ (ไม่รวมยกเลิก)', f.status) + opt('confirmed', 'ยืนยันแล้ว', f.status) + opt('pending', 'รอตรวจสอบ', f.status) + opt('needs_fix', 'ต้องแก้ไข', f.status) + opt('cancelled', 'ยกเลิก', f.status), 'สถานะผู้สมัคร')}
        ${['winners', 'full'].includes(f.reportType) ? sel('awardGroup', opt('', 'ทุกรางวัล', f.awardGroup) + opt('1', 'ชนะเลิศ', f.awardGroup) + opt('2', 'รองชนะเลิศอันดับ 1', f.awardGroup) + opt('3', 'รองชนะเลิศอันดับ 2', f.awardGroup) + opt('honorable', 'ชมเชย', f.awardGroup) + opt('special', 'รางวัลพิเศษ', f.awardGroup), 'ประเภทรางวัล') : ''}
        ${isScore ? sel('judgeId', opt('', 'กรรมการทุกคน', f.judgeId) + S.judges.map((j) => opt(j.judgeId, j.judgeName, f.judgeId)).join(''), 'กรรมการ (Fashion Show)') : ''}
        ${isScore ? sel('finalStatus', opt('', 'ทุกสถานะ', f.finalStatus) + opt('committed', 'ส่งคะแนนแล้ว', f.finalStatus) + opt('notSubmitted', 'ยังไม่ส่ง', f.finalStatus), 'สถานะ Final Submission') : ''}
        ${sel('excelMode', opt('sheets', 'แยก Worksheet ตามหัวข้อ (ช่วงชั้น/ระดับชั้น/ห้อง)', f.excelMode) + opt('single', 'รวมใน Worksheet เดียว', f.excelMode), 'รูปแบบ Excel')}
        <div class="form-group full" style="display:flex;gap:16px;flex-wrap:wrap">
          ${isScore ? '' : `<label class="inline-check"><input type="checkbox" name="mixedGrades" ${f.mixedGrades ? 'checked' : ''}> เฉพาะทีมคละระดับชั้น</label>
          <label class="inline-check"><input type="checkbox" name="mixedClassrooms" ${f.mixedClassrooms ? 'checked' : ''}> เฉพาะทีมคละห้องเรียน</label>
          <label class="inline-check"><input type="checkbox" name="includeContact" ${f.includeContact ? 'checked' : ''}> รวมข้อมูลติดต่อ (ข้อมูลส่วนบุคคล)</label>`}
          ${['winners', 'full'].includes(f.reportType) ? `<label class="inline-check"><input type="checkbox" name="includeUnpublished" ${f.includeUnpublished ? 'checked' : ''}> รวมผลที่ยืนยันแล้วแต่ยังไม่เผยแพร่</label>` : ''}
          ${f.reportType === 'ranking' ? `<label class="inline-check"><input type="checkbox" name="provisional" ${f.provisional ? 'checked' : ''}> อันดับชั่วคราว (Provisional)</label>` : ''}
        </div></div>
        <div class="toolbar"><button class="btn btn-primary" id="preview"><i data-lucide="eye"></i> ดูตัวอย่าง</button>
          <button type="button" class="btn btn-outline" data-out="xlsx"><i data-lucide="file-spreadsheet"></i> Excel (.xlsx)</button>
          <button type="button" class="btn btn-outline" data-out="docx"><i data-lucide="file-text"></i> Word (.docx)</button>
          <button type="button" class="btn btn-outline" data-out="pdf"><i data-lucide="file-down"></i> PDF</button>
          <button type="button" class="btn btn-outline" data-out="print"><i data-lucide="printer"></i> พิมพ์ (Print Preview)</button></div>
        ${f.includeContact ? '<div class="alert alert-warn" style="margin-top:12px"><i data-lucide="shield-alert"></i><div>เอกสารนี้มีข้อมูลส่วนบุคคล (PDPA) — ใช้เพื่อการประสานงานเท่านั้น ห้ามเผยแพร่</div></div>' : ''}
      </form></section>
      <section class="panel" id="pv">${S.data ? previewHtml(S.data) : '<div class="panel-body muted">กด "ดูตัวอย่าง" เพื่อตรวจสอบข้อมูลก่อนส่งออก</div>'}</section>`;
    icons();
    const form = document.getElementById('rf');
    form.addEventListener('change', (e) => {
      const el = e.target;
      S.f[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.name === 'competitionId') S.f.divisionId = '';
      if (el.name === 'gradeId') S.f.classroomId = '';
      S.data = null; render();
    });
    form.onsubmit = (e) => { e.preventDefault(); withBusy(document.getElementById('preview'), async () => { try { S.data = await fetchData(); render(); } catch (err) { showApiError(err); } }); };
    form.querySelectorAll('[data-out]').forEach((b) => b.onclick = () => withBusy(b, () => out(b.dataset.out)));
  }

  const filters = () => { const f = Object.assign({}, S.f); delete f.reportType; delete f.excelMode; if (f.finalStatus === 'notSubmitted') f.finalStatus = 'draft'; return f; };
  const fetchData = () => PKApi.post('exportReport', { reportType: S.f.reportType, filters: filters() });

  function previewHtml(d) {
    const rows = d.sections.reduce((n, s) => n + s.rows.length, 0);
    return `<div class="panel-head"><h2>ตัวอย่าง: ${esc(d.title)}</h2><span class="muted">${d.sections.length} หัวข้อ · ${rows} แถว</span></div>
      ${d.sections.slice(0, 3).map((s) => `<div class="panel-body" style="padding-bottom:0"><h3 style="font-size:1rem;color:var(--burgundy)">${esc(s.name)}</h3></div>
        <div class="table-wrap"><table class="table"><thead><tr>${s.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${s.rows.slice(0, 12).map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${s.columns.length}" class="muted">ไม่มีข้อมูล</td></tr>`}</tbody></table></div>
        ${s.rows.length > 12 ? `<p class="form-hint" style="padding:0 18px">… อีก ${s.rows.length - 12} แถว</p>` : ''}`).join('')}
      ${d.sections.length > 3 ? `<p class="form-hint" style="padding:12px 18px">… และอีก ${d.sections.length - 3} หัวข้อ (อยู่ในไฟล์ที่ส่งออก)</p>` : ''}`;
  }

  const stamp = () => new Date().toISOString().slice(0, 10);
  const fileBase = (d) => `${d.title}${d.subtitle ? ' - ' + d.subtitle : ''} (${stamp()})`.replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const headerLines = (d) => [`${d.header.eventName || 'PK Christmas 2026'} — “${d.header.slogan || 'Give love on Christmas Day'}”`, d.header.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม', d.title, d.subtitle, `จัดทำเมื่อ ${d.generatedAtText}`].filter(Boolean);

  async function out(kind) {
    try {
      if (kind === 'pdf') {
        toast('info', 'กำลังสร้าง PDF (ใช้เวลาประมาณ 10–30 วินาที)');
        const r = await PKApi.post('exportReport', { reportType: S.f.reportType, filters: filters(), format: 'pdf' }, { timeout: 120000 });
        const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
        const d = S.data || { title: r.fileName.replace(/\.pdf$/, ''), subtitle: '' };
        download(new Blob([bytes], { type: 'application/pdf' }), fileBase(d) + '.pdf');
        return toast('success', 'ดาวน์โหลด PDF แล้ว');
      }
      const d = S.data || (S.data = await fetchData());
      if (!d.sections.length) return Swal.fire({ icon: 'info', title: 'ไม่มีข้อมูลตามตัวกรอง', confirmButtonColor: '#790D20' });
      if (kind === 'xlsx') { xlsx(d); toast('success', 'ดาวน์โหลด Excel แล้ว'); }
      if (kind === 'docx') { await docxFile(d); toast('success', 'ดาวน์โหลด Word แล้ว'); }
      if (kind === 'print') printPreview(d);
      render();
    } catch (err) { showApiError(err); }
  }

  /* ---------------- Excel ---------------- */
  function xlsx(d) {
    if (!window.XLSX) throw new Error('โหลดไลบรารี Excel ไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)');
    const wb = XLSX.utils.book_new();
    const head = headerLines(d).map((l) => [l]);
    const used = {};
    const sheetName = (n) => {
      // "รายการ — มัธยมศึกษาตอนต้น" → "ม.ต้น รายการ" เพื่อไม่ให้ชื่อชีตถูกตัดจนแยกช่วงชั้นไม่ออก
      let raw = String(n).replace(/\[ตัวอย่าง\]\s*/g, '');
      const m = raw.match(/^(.*?)\s+—\s+(.*)$/);
      if (m) raw = m[2].replace('มัธยมศึกษาตอนต้น', 'ม.ต้น').replace('มัธยมศึกษาตอนปลาย', 'ม.ปลาย') + ' ' + m[1];
      let s = raw.replace(/มัธยมศึกษาตอนต้น/g, 'ม.ต้น').replace(/มัธยมศึกษาตอนปลาย/g, 'ม.ปลาย').replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').slice(0, 28).trim() || 'Sheet';
      let k = s, i = 2; while (used[k]) k = s.slice(0, 25) + ' ' + i++;
      used[k] = true; return k;
    };
    const widths = (aoa) => { const w = []; aoa.forEach((r) => r.forEach((v, i) => { w[i] = Math.max(w[i] || 6, Math.min(50, String(v === null || v === undefined ? '' : v).length + 2)); })); return w.map((x) => ({ wch: x })); };
    const block = (s) => [[s.name], s.columns].concat(s.rows).concat(s.note ? [[s.note]] : []).concat(s.signature ? [[], ['ลงชื่อ ....................................... ผู้ตรวจสอบ']] : []);
    if (S.f.excelMode === 'single' || d.sections.length === 1) {
      const aoa = head.concat([[]]); d.sections.forEach((s) => { aoa.push(...block(s), []); });
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = widths(aoa.slice(head.length)); XLSX.utils.book_append_sheet(wb, ws, sheetName(d.title));
    } else {
      d.sections.forEach((s) => { const aoa = head.concat([[]], block(s)); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = widths(block(s)); XLSX.utils.book_append_sheet(wb, ws, sheetName(s.name)); });
    }
    XLSX.writeFile(wb, fileBase(d) + '.xlsx');
  }

  /* ---------------- Word ---------------- */
  async function docxFile(d) {
    if (!window.docx) throw new Error('โหลดไลบรารี Word ไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)');
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, PageOrientation, Footer, PageNumber, ImageRun, ShadingType } = docx;
    const FONT = 'TH Sarabun New';
    const wide = d.sections.some((s) => s.columns.length > 7);
    const t = (text, o) => new TextRun(Object.assign({ text: String(text === null || text === undefined ? '' : text), font: FONT, size: 30 }, o || {}));
    let logo = null;
    try { const r = await fetch('../' + (window.PK_CONFIG.LOGO_PATH || 'assets/images/school-logo.png')); if (r.ok) logo = await r.arrayBuffer(); } catch (e) { /* ไม่มีโลโก้ */ }
    const children = [];
    if (logo) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: logo, transformation: { width: 64, height: 64 } })] }));
    headerLines(d).forEach((l, i) => children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [t(l, { bold: i <= 2, size: i === 2 ? 40 : 30, color: i === 0 || i === 2 ? '790D20' : '222222' })] })));
    d.sections.forEach((s) => {
      children.push(new Paragraph({ spacing: { before: 240, after: 80 }, children: [t(s.name, { bold: true, size: 32, color: '790D20' })] }));
      const fs = s.columns.length > 10 ? 22 : 26;
      const rows = [new TableRow({ tableHeader: true, children: s.columns.map((c) => new TableCell({ shading: { type: ShadingType.CLEAR, fill: 'F5E6CC', color: 'auto' }, children: [new Paragraph({ children: [t(c, { bold: true, size: fs })] })] })) })]
        .concat((s.rows.length ? s.rows : [s.columns.map(() => '')]).map((r) => new TableRow({ height: s.signature ? { value: 520, rule: 'atLeast' } : undefined, children: r.map((v) => new TableCell({ children: [new Paragraph({ children: [t(v, { size: fs })] })] })) })));
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
      if (s.note) children.push(new Paragraph({ spacing: { before: 60 }, children: [t(s.note, { italics: true, size: 24, color: '555555' })] }));
      if (s.signatureLabel) children.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 400 }, children: [t('.............................................................'), t(s.signatureLabel, { break: 1 })] }));
    });
    children.push(new Paragraph({ spacing: { before: 600 }, children: [t('ลงชื่อ ................................................. ' + d.signatures[0] + '          ลงชื่อ ................................................. ' + d.signatures[1])] }));
    const doc = new Document({ sections: [{
      properties: { page: { size: wide ? { orientation: PageOrientation.LANDSCAPE } : {}, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ font: FONT, size: 22, color: '777777', children: [`${d.header.eventName || 'PK Christmas 2026'} · ${d.title} · หน้า `, PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES] })] })] }) },
      children
    }] });
    download(await Packer.toBlob(doc), fileBase(d) + '.docx');
  }

  /* ---------------- Print preview (A4) ---------------- */
  function printPreview(d) {
    const w = window.open('', '_blank');
    if (!w) return Swal.fire({ icon: 'warning', title: 'เบราว์เซอร์บล็อกหน้าต่างใหม่', text: 'กรุณาอนุญาต Pop-up', confirmButtonColor: '#790D20' });
    const wide = d.sections.some((s) => s.columns.length > 7);
    const logo = new URL('../' + (window.PK_CONFIG.LOGO_PATH || 'assets/images/school-logo.png'), location.href).href;
    const fallback = new URL('../' + window.PK_CONFIG.LOGO_FALLBACK, location.href).href;
    w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${esc(d.title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet">
      <style>@page{size:A4 ${wide ? 'landscape' : 'portrait'};margin:12mm}body{font-family:Sarabun,Tahoma,sans-serif;font-size:11pt;color:#222}
      .hd{text-align:center;margin-bottom:10px}.hd img{width:56px;height:56px;object-fit:contain}.hd b{display:block;color:#790D20}.hd .t{font-size:16pt;color:#650D1C;font-weight:700}
      h2{font-size:12.5pt;color:#790D20;margin:16px 0 6px}table{width:100%;border-collapse:collapse;page-break-inside:auto}tr{page-break-inside:avoid}
      th,td{border:1px solid #B8A88E;padding:3px 6px;font-size:${wide ? '9.5pt' : '10.5pt'};text-align:left;vertical-align:top}th{background:#F5E6CC}
      thead{display:table-header-group}.sig td{height:24px}.note{font-size:9.5pt;color:#555;font-style:italic}.signs{display:flex;justify-content:space-around;margin-top:40px}
      .bar{position:sticky;top:0;background:#fff;padding:8px;border-bottom:1px solid #ddd;text-align:right}@media print{.bar{display:none}}</style></head><body>
      <div class="bar"><button onclick="window.print()" style="padding:8px 18px;font-size:12pt">🖨️ พิมพ์ / บันทึกเป็น PDF</button></div>
      <div class="hd"><img src="${esc(logo)}" onerror="this.onerror=null;this.src='${esc(fallback)}'">${headerLines(d).map((l, i) => i === 2 ? `<div class="t">${esc(l)}</div>` : `<div>${i === 0 ? '<b>' + esc(l) + '</b>' : esc(l)}</div>`).join('')}</div>
      ${d.sections.map((s) => `<h2>${esc(s.name)}</h2><table class="${s.signature ? 'sig' : ''}"><thead><tr>${s.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${s.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${s.columns.length}">ไม่มีข้อมูล</td></tr>`}</tbody></table>
        ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}${s.signatureLabel ? `<p style="text-align:right;margin-top:30px">.............................................<br>${esc(s.signatureLabel)}</p>` : ''}`).join('')}
      <div class="signs">${d.signatures.map((x) => `<div style="text-align:center">ลงชื่อ ...................................................<br>(${esc(x)})</div>`).join('')}</div></body></html>`);
    w.document.close();
  }

  A.views.reports = viewReports;
})();
