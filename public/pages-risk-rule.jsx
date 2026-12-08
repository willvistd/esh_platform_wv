// 윌앤비전 - 위험성평가 규정 작성·출력 (사업장용)
//   · 위험성평가 진입 화면 상단 카드에서 열림(nav: risk-rule)
//   · 사업장은 '고칠 곳'(사업장명 · 날짜 · 작성자 · 조직표)만 입력 → 규정 전체(표지~서식 10)가 자동 완성 → 전체 인쇄
//   · 본문은 고정(본사 표준). 본사 검토자·승인자 이름/서명은 DB 설정(risk_rule_base)에서 관리(코드에 이름을 적지 않음)

const RR_FIG = "assets/risk-rule-fig1.png";
const RR_LOGO = "assets/logo-will-vision-full.png";  // 머릿말: 세로형(심볼+꿈을 주는 기업+(주)윌앤비전) 원본 로고
const RR_LOGO_WIDE = "assets/logo-will-vision2.png"; // 표지 하단: 가로형 로고(원본과 동일)
const RR_DOCNO = "WILLVI-SH-P-05";
const RR_LS = "wv_risk_rule_v1";
const RR_TOTAL_PAGES = 21;

// 날짜 안전화: 브라우저 date 입력이 연도를 5~6자리까지 받는 문제(yyyyy) 방지 → 4자리로 자름
const rrSafeDate = (s) => { const m = /^(\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(s || "").trim()); if (!m) return String(s || ""); const y = m[1].length > 4 ? m[1].slice(-4) : m[1]; return `${y}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`; };
const rrFmt = (iso) => (iso ? rrSafeDate(iso).replace(/-/g, ".") + "." : "");
const rrAbs = (p) => { try { return new URL(p, window.location.href).href; } catch (e) { return p; } };

// ── 문서 서식(화면 미리보기와 인쇄 공용) ──
const RR_CSS = `
.rrd{font-family:'Malgun Gothic','맑은 고딕','Noto Sans KR','Apple SD Gothic Neo',sans-serif;color:#111;font-size:12pt;line-height:1.4;word-break:keep-all}
.rrd *{box-sizing:border-box}
.rrd .pg{width:210mm;min-height:295mm;padding:9mm 15mm 11mm;background:#fff;position:relative;break-after:page;page-break-after:always}
.rrd .pg.land{width:297mm;min-height:208mm;padding:7mm 12mm 9mm;page:land}
.rrd .pg:last-child{break-after:auto;page-break-after:auto}
.rrd table{border-collapse:collapse}
.rrd td,.rrd th{border:1px solid #222;padding:2px 4px;vertical-align:middle;font-size:11pt;line-height:1.3}
.rrd tr{break-inside:avoid;page-break-inside:avoid}
.rrd th{background:#f1f1f1;font-weight:700;text-align:center}
.rrd .hd{width:100%;margin-bottom:6mm}
.rrd .hd td{font-size:10pt}
.rrd .hd .tt{text-align:center;font-weight:800;font-size:12pt;line-height:1.35}
.rrd .hd .k{background:#f1f1f1;text-align:center;white-space:nowrap;width:22mm}
.rrd .hd img{height:17mm;width:auto;display:block;margin:0 auto}
.rrd .ft{position:absolute;right:15mm;bottom:5mm;font-size:8pt;color:#444;border:1px solid #888;padding:1px 10px}
.rrd .land .ft{right:12mm;bottom:4mm}
.rrd h2{font-size:12pt;margin:14px 0 4px;font-weight:800}
.rrd .art{margin:7px 0 2px;text-indent:0}
.rrd .art b.n{font-weight:800}
.rrd .ind1{padding-left:5mm}
.rrd .ind2{padding-left:10mm}
.rrd .ind3{padding-left:15mm}
.rrd .cap{font-weight:700;text-align:center;margin:8px 0 3px;font-size:12pt}
.rrd .tb td,.rrd .tb th{font-size:9.5pt}
.rrd .ttl{font-weight:800;font-size:13pt;text-align:center;padding:5px;background:#eee}
.rrd .box{border:1px solid #222;padding:6px 9px;font-size:9pt}
.rrd .fill{background:#fff3a8;padding:0 3px;border-radius:2px}
.rrd .fill.empty{background:#fff3a8;color:#a16207}
.rrd .cv{border:1.5px solid #1e3a5f;min-height:236mm;padding:0 0 10mm;position:relative}
.rrd .cv .top{text-align:right;font-size:8pt;padding:3px 8px;border-bottom:1px solid #1e3a5f}
.rrd .cv .big{text-align:center;font-size:32pt;font-weight:800;margin:52mm 0 8mm;letter-spacing:1px}
.rrd .cv .sn{text-align:center;color:#1e40af;font-size:16pt;margin:30mm 0 10mm}
.rrd .sig{height:14mm;max-width:30mm;object-fit:contain;display:block;margin:0 auto}
.rrd .cb{display:inline-block;width:3.3mm;height:3.3mm;border:1px solid #222;vertical-align:-0.5mm;margin-right:1mm}
.rrd .org{width:100%;margin:6px 0}
.rrd .org td{border:none;padding:0}
.rrd .ob{border:1px solid #4b6b4b;background:#fff;text-align:center;font-size:9.5pt;padding:2px 3px;min-height:6mm}
.rrd .ob.g{background:#dbeedb}
.rrd .ob.h{background:#cbe6cb;font-weight:700}
.rrd .rows td{height:8mm}
@media screen{
  .rrd .pg{box-shadow:0 1px 8px rgba(0,0,0,.18);margin:0 auto 14px}
}
@media print{
  .rrd .fill,.rrd .fill.empty{background:none;color:inherit;padding:0}
  .rrd .fill.empty{display:inline-block;min-width:22mm;border-bottom:1px solid #444;color:transparent}
  .rrd .pg{box-shadow:none;margin:0}
}
@page{size:A4 portrait;margin:0}
@page land{size:A4 landscape;margin:0}
`;

// 값이 비어 있으면 노랗게 표시(화면) / 밑줄(인쇄)
const RF = ({ v, ph }) => <span className={"fill" + (v ? "" : " empty")}>{v || ph || "    "}</span>;
const CB = () => <span className="cb" />;

// 쪽 머리말(로고 · 문서번호 · 제개정일자 · 쪽수)
const RRHead = ({ no, total, date }) => (
  <table className="hd">
    <tbody>
      <tr>
        <td colSpan={4} style={{ textAlign: "right", border: "none", padding: "0 0 2px", fontSize: "8pt" }}>안전보건경영시스템</td>
      </tr>
      <tr>
        <td rowSpan={4} style={{ width: "30mm" }}><img src={rrAbs(RR_LOGO)} alt="" /></td>
        <td rowSpan={2} className="tt">안전보건관리체계</td>
        <td className="k">문서번호</td><td style={{ width: "34mm" }}>{RR_DOCNO}</td>
      </tr>
      <tr><td className="k">제ㆍ개정일자</td><td><RF v={date} ph="착수일" /></td></tr>
      <tr>
        <td rowSpan={2} className="tt">위험성평가 규정</td>
        <td className="k">개정차수</td><td>0</td>
      </tr>
      <tr><td className="k">페이지</td><td>{no} / {total}</td></tr>
    </tbody>
  </table>
);

// 서명(확인) 칸 이미지
const SigImg = ({ url }) => (url ? <img className="sig" src={url} alt="" /> : null);

// 빈 표 줄
const rrRows = (n, cols, h) => Array.from({ length: n }).map((_, i) => (
  <tr key={i}>{Array.from({ length: cols }).map((__, j) => <td key={j} style={h ? { height: h } : null}>{" "}</td>)}</tr>
));

// 서식 공통 결재칸
const Approval = ({ labels }) => (
  <table style={{ width: "62mm" }}>
    <tbody>
      <tr>{labels.map((l, i) => <th key={i} style={{ width: "15mm" }}>{l}</th>)}</tr>
      <tr>{labels.map((l, i) => <td key={i} style={{ height: "13mm" }}>{" "}</td>)}</tr>
    </tbody>
  </table>
);

// ── 문서 본문 ──
const RiskRuleDoc = ({ v, base }) => {
  const rev = v.rev;
  const dW = v.dateW || rev, dR = v.dateR || rev, dA = v.dateA || rev;
  const resp = base.responsible || base.approver || "";
  const depts = (v.depts || []).slice(0, 5);
  while (depts.length < 5) depts.push({ dept: "", names: "" });
  const TOTAL = RR_TOTAL_PAGES;
  let pn = 0;
  const H = (n, d) => <RRHead no={n} total={TOTAL} date={d} />;

  const out = [];
  const add = (land, fn) => { pn += 1; const n = pn; out.push(<section key={n} className={"pg" + (land ? " land" : "")}>{fn(n)}<div className="ft">안전보건관리체계 절차서</div></section>); };

  // 1쪽 표지
  add(false, (n) => (
    <div className="cv">
      <div className="big">위험성평가 규정</div>
      <div className="sn">(사업장명: <RF v={v.siteName} ph="사업장명" />)</div>
      <table style={{ margin: "0 auto", width: "108mm" }}>
        <tbody>
          <tr><th style={{ height: "9mm" }}>구 분</th><th>작 성</th><th>검 토</th><th>승 인</th></tr>
          <tr><th style={{ height: "11mm" }}>성 명</th><td style={{ textAlign: "center" }}><RF v={v.writer} ph="작성자" /></td><td style={{ textAlign: "center" }}>{base.reviewer}</td><td style={{ textAlign: "center" }}>{base.approver}</td></tr>
          <tr><th>서명(확인)</th><td style={{ height: "24mm" }}>{" "}</td><td><SigImg url={base.sigReviewer} /></td><td><SigImg url={base.sigApprover} /></td></tr>
          <tr><th style={{ height: "11mm" }}>일 자</th><td style={{ textAlign: "center" }}><RF v={dW} ph="작성일" /></td><td style={{ textAlign: "center" }}><RF v={dR} ph="검토일" /></td><td style={{ textAlign: "center" }}><RF v={dA} ph="승인일" /></td></tr>
        </tbody>
      </table>
      <div style={{ position: "absolute", bottom: "13mm", left: 0, right: 0, textAlign: "center" }}><img src={rrAbs(RR_LOGO_WIDE)} alt="" style={{ width: "55mm", height: "15mm" }} /></div>
    </div>
  ));

  // 2쪽 제·개정 이력
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "4px 0 6px" }}>□ 제 · 개정 이력</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><th rowSpan={2} style={{ width: "14mm" }}>Rev. No</th><th rowSpan={2} style={{ width: "28mm" }}>제ㆍ개정일<br />(Date)</th><th rowSpan={2}>내용 (Description)</th><th colSpan={3}>작성부서</th></tr>
          <tr><th style={{ width: "20mm" }}>작성</th><th style={{ width: "20mm" }}>검토</th><th style={{ width: "20mm" }}>승인</th></tr>
          <tr>
            <td style={{ textAlign: "center", height: "10mm" }}>0</td>
            <td style={{ textAlign: "center" }}><RF v={rev} ph="착수일" /></td>
            <td>안전보건관리체계구축을 위한 최초 제정</td>
            <td style={{ textAlign: "center" }}><RF v={v.writer} ph="작성자" /></td>
            <td style={{ textAlign: "center" }}>{base.reviewer}</td>
            <td style={{ textAlign: "center" }}>{base.approver}</td>
          </tr>
          {rrRows(17, 6, "10mm")}
        </tbody>
      </table>
    </>
  ));

  // 3쪽 제1~3조
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제1조(목적)</b> 이 실시규정은 우리 회사 전체의 유해·위험요인을 파악하고 위험성을 판단·결정한 후 위험성을 감소시키기 위해 필요한 조치를 실시함을 목적으로 한다.</p>
      <p className="art"><b className="n">제2조(적용)</b> 이 실시규정은 우리 회사에서 수행하는 모든 작업, 설비 및 공정의 위험성평가에 대한 범위, 절차, 책임과 권한에 대하여 적용한다.</p>
      <p className="art"><b className="n">제3조(용어의 정의)</b></p>
      {[
        ["1) 공정분류", "위험성 평가 대상으로 공정 또는 작업으로 분류하는 방법"],
        ["2) 위험성평가", "유해위험요인을 파악하고 해당 유해위험요인에 의한 사망·부상 또는 질병의 발생 가능성과 중대성을 판단·결정하고 감소대책을 수립하여 이행하는 일련의 과정을 말한다."],
        ["3) 유해위험요인", "유해위험을 일으킬 잠재적 가능성이 있는 것의 고유한 특징이나 속성을 말한다."],
        ["4) 유해위험요인 파악", "유해요인과 위험요인을 찾아내는 과정을 말한다."],
        ["5) 위험성", "유해위험요인이 부상 또는 질병으로 이어질 수 있는 가능성(빈도)과 중대성(강도)을 조합한 것을 의미한다."],
        ["6) 위험성 결정", "유해위험요인별로 부상 또는 질병으로 이어질 수 있는 가능성과 중대성의 크기를 각각 판단하여 위험성의 크기를 산출하고, 유해위험요인별로 위험성의 크기가 허용 가능한 범위인지 여부를 판단하는 것을 말한다."],
        ["7) 위험성 감소대책 수립 및 실행", "위험성 결정 결과 허용 불가능한 위험성을 합리적으로 실천 가능한 범위에서 가능한 한 낮은 수준으로 감소시키기 위한 대책을 수립하고 실행하는 것을 말한다."],
        ["8) 기록", "사업장에서 위험성평가 활동을 수행한 근거와 그 결과를 문서로 작성하여 보존하는 것을 말한다."],
      ].map(([a, b], i) => (
        <div key={i} className="ind1" style={{ margin: "5px 0" }}><div>{a}</div><div className="ind1">{b}</div></div>
      ))}
    </>
  ));

  // 4쪽 제4조 조직
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제4조(조직의 구성)</b> 위험성평가 조직의 구성은 〈표 1〉과 같이 한다.</p>
      <div className="cap">〈표 1〉 위험성평가 조직</div>
      <div style={{ border: "1px solid #222", padding: "7mm 6mm 8mm" }}>
        {/* 상단: 안전보건관리책임자(중앙) · 위험성평가 담당자(우측) */}
        <div style={{ position: "relative", display: "flex", justifyContent: "center", minHeight: "17mm" }}>
          <div style={{ width: "48mm" }}>
            <div className="ob h">안전보건관리책임자</div>
            <div style={{ display: "flex", gap: 3, marginTop: 3 }}>
              <div className="ob" style={{ width: "34%" }}>성명</div>
              <div className="ob" style={{ flex: 1 }}>{resp || " "}</div>
            </div>
          </div>
          <div style={{ width: "44mm", position: "absolute", right: 0, top: "9mm" }}>
            <div className="ob h">위험성평가 담당자</div>
            <div style={{ display: "flex", gap: 3, marginTop: 3 }}>
              <div className="ob" style={{ width: "34%" }}>성명</div>
              <div className="ob" style={{ flex: 1 }}><RF v={v.manager} ph="담당자" /></div>
            </div>
          </div>
        </div>
        {/* 연결선: 책임자 아래 세로선 → 가로선 → 5열 세로선 */}
        <div style={{ position: "relative", height: "9mm", width: "90%", margin: "0 auto" }}>
          <div style={{ position: "absolute", left: "50%", top: 0, height: "4.5mm", borderLeft: "1px solid #4b6b4b" }} />
          <div style={{ position: "absolute", left: "10%", right: "10%", top: "4.5mm", borderTop: "1px solid #4b6b4b" }} />
          {[0, 1, 2, 3, 4].map(i => (
            <div key={i} style={{ position: "absolute", left: `${10 + i * 20}%`, top: "4.5mm", height: "4.5mm", borderLeft: "1px solid #4b6b4b" }} />
          ))}
        </div>
        {/* 5열: 근로자 · 부서명 · 성명 · 근로자 */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 5 }}>
          {depts.map((d, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div className="ob g">근로자</div>
              <div className="ob g"><RF v={d.dept} ph="부서명" /></div>
              <div className="ob" style={{ minHeight: "12mm", whiteSpace: "pre-line" }}><RF v={d.names} ph="성명" /></div>
              <div className="ob g">근로자</div>
            </div>
          ))}
        </div>
      </div>
    </>
  ));

  // 5쪽 제5조 표2 + 제6조 + 제7조
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제5조(역할과 책임)</b> 위험성평가 조직의 역할과 책임은 〈표 2〉와 같이 한다.</p>
      <div className="cap">〈표 2〉 조직의 역할과 책임</div>
      <table className="tb" style={{ width: "100%" }}>
        <tbody>
          <tr><th style={{ width: "34mm" }}>조 직</th><th>역할과 책임(권한)</th></tr>
          {[
            ["안전보건관리책임자", "(경영책임자 등)", "《 위험성평가의 총괄 관리 》", ["사업주의 의지 구현", "- 방침과 추진목표를 문서화하고 게시", "- 실시계획서 작성 지원", "- 위험성평가 실행을 위한 조직구성과 역할 부여", "위험성평가 사업주 교육 이수", "예산지원 및 산업재해예방 노력", "무재해 운동 참여 및 작업전 안전점검 활동 독려"]],
            ["관리감독자", "(위험성평가담당자와 겸직가능)", "《 위험성평가 실시 》", ["유해·위험요인을 파악하고 위험성 판단 및 결정", "위험성 감소대책의 수립 및 실행", "위험성평가 실시시기, 절차와 내용", "책임과 권한 인지 및 이행"]],
            ["근로자대표(작업자)", "(위험성평가담당자와 겸직가능)", "《 위험성평가 참여 》", ["담당업무와 관련된 위험성평가 활동에 참여", "담당업무에 대한 안전보건수칙 및 위험성평가결과 감소대책 확인", "비상상황에 대한 대비 및 대응방법 숙지", "출입허가절차 및 위험한 장소 인지"]],
            ["위험성평가 담당자", "(관리감독자 및 근로자와 겸직가능)", "《 위험성평가의 실행 관리 및 지원 》", ["위험성평가 담당자 교육 이수", "위험성평가 실시규정 수립 및 실행", "안전보건정보 수집 및 재해조사관련 자료 등을 기록", "근로자에게 위험성평가 교육을 실시하고 기록유지", "위험성평가 검토 및 결과에 대한 기록, 보관"]],
          ].map(([a, b, c, items], i) => (
            <tr key={i}>
              <td style={{ textAlign: "center", fontWeight: 700 }}>{a}<div style={{ fontWeight: 400, fontSize: "8pt", marginTop: 3 }}>{b}</div></td>
              <td style={{ padding: "6px 9px" }}>
                <div style={{ fontWeight: 700, marginBottom: 3 }}>{c}</div>
                {items.map((t, k) => <div key={k} className={t.startsWith("- ") ? "ind2" : "ind1"}>{t.startsWith("- ") ? t : "○ " + t}</div>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ fontSize: "9pt", margin: "5px 0 0" }}>※ 구체적인 실시 방법은 사업장의 규모에 따라 조정할 필요가 있지만, 중소규모의 사업장에서는 인력의 사정을 감안하여 1인 2역의 업무분담을 할 수 있다.</div>
      <p className="art"><b className="n">제6조(평가대상)</b> 근로자(협력업체, 방문객 포함)에게 안전·보건상 영향을 주는 다음 사항 등을 평가대상으로 한다.</p>
      <div className="ind1">1) 회사 내부 또는 외부에서 작업장에 제공되는 모든 기계·기구 및 설비</div>
      <div className="ind1">2) 작업장에서 보유 또는 취급하고 있는 모든 유해물질</div>
      <div className="ind1">3) 일상적인 작업(협력업체 포함) 및 비일상적인 작업(수리 또는 정비 등)</div>
      <div className="ind1">4) 발생할 수 있는 비상조치 작업</div>
    </>
  ));

  // 6쪽 제7조 + 제8조
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제7조(실시시기)</b> 우리 회사 위험성평가 실시 시기는 다음과 같다.</p>
      <div className="ind1">1) 최초평가 : 처음으로 실시하는 위험성평가를 말하며 사업개시 1개월이내에 실시한다.</div>
      <div className="ind3">단, 1개월 미만 작업 및 공사는 작업개시 후 지체없이 실시한다.</div>
      <div className="ind1">2) 정기평가 : 최초 평가 후 사업장 전반에 대해 매년(1회/년) 정기적으로 실시한다.</div>
      <div className="ind1">3) 수시평가 : 해당 계획의 실행을 착수하기 전 또는 작업 개시(재개) 전에 실시한다.</div>
      {["① 사업장 건설물의 설치·이전·변경 또는 해체 시", "② 기계·기구, 설비, 원재료 등의 신규 도입 또는 변경 시", "③ 건설물, 기계·기구, 설비 등의 정비 또는 보수 시", "④ 작업방법 또는 작업절차의 신규 도입 또는 변경 시", "⑤ 중대산업사고 또는 산업재해(휴업 이상의 요양을 요하는 경우) 발생 시", "⑥ 그 밖에 사업주가 필요하다고 판단한 경우"].map((t, i) => <div key={i} className="ind2">{t}</div>)}
      <p className="art"><b className="n">제8조(실시방법)</b></p>
      <div className="ind1">1) 사업주는 다음과 같은 방법으로 위험성평가를 실시하여야 한다</div>
      {[
        "① 안전보건관리책임자 등 해당 사업장에서 사업의 실시를 총괄 관리하는 사람에게 위험성 평가의 실시를 총괄 관리하게 할 것",
        "② 사업장의 안전관리자, 보건관리자 등이 위험성평가의 실시에 관하여 안전보건관리책임자를 보좌하고 지도·조언하게 할 것",
        "③ 유해·위험요인을 파악하고, 다음 각 목의 방법 중 사업장의 공정 및 작업 특성에 적합한 기법을 선정하여 위험성을 결정할 것",
      ].map((t, i) => <div key={i} className="ind2">{t}</div>)}
      <div className="ind3">가. 위험 가능성과 중대성을 조합한 빈도ㆍ강도법</div>
      <div className="ind3">나. 위험성 수준 3단계(저ㆍ중ㆍ고) 판단법</div>
      {[
        "④ 해당 공정의 작업 내용을 잘 아는 근로자를 위험성평가의 전 과정(사전준비, 유해·위험요인 파악, 위험성 결정, 감소대책 수립·이행 및 결과 공유)에 참여시킬 것",
        "⑤ 기계·기구, 설비 등과 관련된 위험성평가에는 해당 기계·기구, 설비 등에 전문지식을 갖춘 사람을 참여하게 할 것",
        "⑥ 안전·보건관리자의 선임 의무가 없는 경우에는 제2호에 따른 업무를 수행할 사람을 지정하는 등 그 밖에 위험성평가를 위한 체제를 구축할 것",
        "⑦ 근로자대표가 위험성평가 참여를 요구하는 경우 사업주는 특별한 사유가 없는 한 반드시 근로자대표를 위험성평가에 참여시켜야 한다.",
      ].map((t, i) => <div key={i} className="ind2">{t}</div>)}
      <div className="ind1" style={{ marginTop: 4 }}>2) 사업주는 제1항에서 정하고 있는 자에 대해 위험성평가를 실시하기 위해 필요한 교육을 실시하여야 한다. 이 경우 위험성평가에 대해 외부에서 교육을 받았거나, 관련 학문을 전공하여 관련 지식이 풍부한 경우에는 필요한 부분만 교육을 실시하거나 교육을 생략할 수 있다.</div>
      <div className="ind1" style={{ marginTop: 4 }}>3) 사업주가 위험성평가를 실시하는 경우에는 산업안전·보건 전문가 또는 전문기관의 컨설팅을 받을 수 있다.</div>
      <div className="ind1" style={{ marginTop: 4 }}>4) 사업주는 위험성평가를 통해 파악된 유해·위험요인과 감소대책 등을 작업 전 안전점검회의(TBM) 등을 통하여 근로자에게 상시 알려야 한다.</div>
    </>
  ));

  // 7쪽 제9조 절차 + 1단계
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제9조(추진절차)</b> 위험성평가 절차는 〈그림 1〉과 같이 한다.</p>
      <div className="cap">〈그림 1〉 위험성평가 절차</div>
      <div style={{ textAlign: "center" }}><img src={rrAbs(RR_FIG)} alt="위험성평가 절차" style={{ width: "112mm" }} /></div>
      <div className="ind1" style={{ marginTop: 6, fontWeight: 700 }}>1) &lt;1단계&gt; 사전준비</div>
      <div className="ind2">① 평가대상을 작업 별로 분류하여 선정</div>
      <div className="ind2">② 평가대상 작업의 안전보건상 위험정보 사전파악</div>
      {["가. 작업표준, 작업절차 등에 관한 정보", "나. 기계·기구, 설비 등의 사양서, 물질안전보건자료(MSDS) 등의 유해·위험 요인에 관한 정보", "다. 기계·기구, 설비 등의 공정 흐름과 작업 주변의 환경에 관한 정보", "라. 도급 사업 시 혼재 작업의 위험성 및 작업 상황 등에 관한 정보", "마. 재해사례, 재해통계 등에 관한 정보", "바. 작업환경측정결과, 근로자 건강진단결과에 관한 정보", "사. 그 밖에 위험성평가에 참고가 되는 자료 등"].map((t, i) => <div key={i} className="ind3">{t}</div>)}
    </>
  ));

  // 8쪽 2단계 + 3단계(가)
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div className="ind1" style={{ fontWeight: 700 }}>2) &lt;2단계&gt; 유해위험요인 파악</div>
      <div className="ind2">① 유해위험요인을 파악할 때는 다음의 방법을 포함하여 파악</div>
      {["가. 사업장 순회점검에 의한 방법 (특별한 사정이 없는 한 적용)", "나. 근로자의 상시적 제안에 의한 방법", "다. 설문, 인터뷰 등 청취조사에 의한 방법", "라. 물질안전보건자료, 작업환경측정결과, 특수건강진단결과 등 안전보건 자료에 의한 방법", "마. 위험수준 3단계 판단법에 의한 방법", "바. 그 밖에 사업장의 특성에 적합한 방법"].map((t, i) => <div key={i} className="ind3">{t}</div>)}
      <div className="ind2">② 유해위험요인이 최대한 누락되지 않도록 하고, 예상하지 못했던 유해 위험요인이 나중에 발견되거나 새로운 유해위험요인으로 사고가 발생한 경우에는 유해위험요인에 포함하여 누락되지 않도록 관리</div>
      <div className="ind2">③ 유해위험요인 파악 시에는 해당 공정 또는 작업의 근로자를 포함시켜 파악하고, 유해위험요인 청취조사표를 작성하여 참여할 수 있도록 관리</div>
      <div className="ind1" style={{ fontWeight: 700, marginTop: 8 }}>3) &lt;3단계&gt; 위험성 결정</div>
      <div className="ind2">① 2단계에서 파악된 작업의 유해위험요인의 위험성을 아래의 기준에 의해 판단하고, 위험성이 허용 가능한지 여부, 위험성 감소 조치가 필요한지 여부를 결정한다.</div>
      <div className="ind3">가. 피해 발생 가능성은 &lt;표 1&gt;을 적용한다.</div>
      <div className="cap">&lt;표 1&gt; 가능성</div>
      <table className="tb" style={{ width: "100%" }}>
        <tbody>
          <tr><th style={{ width: "16mm" }}>구분</th><th style={{ width: "16mm" }}>가능성</th><th>내용(예시)</th></tr>
          <tr><td style={{ textAlign: "center" }}>상</td><td style={{ textAlign: "center" }}>3</td><td>발생 가능성이 높음 (자주 발생)<br />안전장치가 설치되지 않고, 안전수칙, 작업표준 등이 없으며 표시·표지가 부착되지 않음</td></tr>
          <tr><td style={{ textAlign: "center" }}>중</td><td style={{ textAlign: "center" }}>2</td><td>발생 가능성이 있음 (가끔 발생)<br />안전장치, 안전수칙 등은 마련되어 있으나, 근로자들이 작업불편 등으로 해제하거나 안전수칙을 무시할 가능성이 있음</td></tr>
          <tr><td style={{ textAlign: "center" }}>하</td><td style={{ textAlign: "center" }}>1</td><td>발생 가능성이 낮음 (거의 없음, 무시할 수 있을 정도)<br />방호덮개, 안전장치 등이 설치되어 있으며, 근로자의 불안전한 행동에 대비한 안전조치가 전반적으로 잘 되어 있음</td></tr>
        </tbody>
      </table>
      <div className="ind3" style={{ marginTop: 8 }}>나. 피해의 중대성은 &lt;표 2&gt;를 적용한다.</div>
      <div className="cap">&lt;표 2&gt; 중대성</div>
      <table className="tb" style={{ width: "100%" }}>
        <tbody>
          <tr><th style={{ width: "16mm" }}>구분</th><th style={{ width: "16mm" }}>중대성</th><th>내용</th></tr>
          <tr><td style={{ textAlign: "center" }}>대</td><td style={{ textAlign: "center" }}>3</td><td>ㅇ 사망, 실명, 장애 등을 초래할 수 있는 사고<br />ㅇ 화학물질, 분진 등의 노출기준(권고기준)의 50% 초과인 경우<br />ㅇ 발암성, 변이원성, 생식독성 물질 취급<br />ㅇ 직업병 유소견자 발생</td></tr>
          <tr><td style={{ textAlign: "center" }}>중</td><td style={{ textAlign: "center" }}>2</td><td>ㅇ 업무복귀가 가능하고, 완치할 수 있는 상해를 초래할 수 있는 사고<br />ㅇ 의료기관이 치료를 요하는 사고<br />ㅇ 화학물질, 분진 등의 노출기준(권고기준)의 10% 초과 ~ 50% 이하인 경우</td></tr>
          <tr><td style={{ textAlign: "center" }}>소</td><td style={{ textAlign: "center" }}>1</td><td>ㅇ 아차사고를 초래할 수 있는 경우<br />ㅇ 화학물질, 분진 등의 노출기준(권고기준)의 10% 이하인 경우</td></tr>
        </tbody>
      </table>
    </>
  ));

  // 9쪽 위험성 크기 + 표4 + 4단계
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div className="ind3">다. 위험성의 크기는 사업장의 공정 및 작업 특성에 적합한 기법을 선정하여 &lt;표 3-1&gt;, &lt;표 3-2&gt; 같이 한다.</div>
      <table style={{ width: "100%", margin: "6px 0" }}><tbody><tr><td className="ttl" style={{ fontSize: "10.5pt" }}>위험성 = 가능성(빈도) × 중대성(강도)</td></tr></tbody></table>
      <div className="cap">&lt;표 3-1&gt; 위험성 판단 (빈도·강도법)</div>
      <table className="tb" style={{ width: "74mm", margin: "0 auto" }}>
        <tbody>
          <tr><th rowSpan={2}>가능성 \ 중대성</th><th rowSpan={2}>수준</th><th>대</th><th>중</th><th>소</th></tr>
          <tr><th>3</th><th>2</th><th>1</th></tr>
          {[["높음", 3, [9, 6, 3]], ["보통", 2, [6, 4, 2]], ["낮음", 1, [3, 2, 1]]].map(([a, b, c], i) => (
            <tr key={i}><td style={{ textAlign: "center" }}>{a}</td><td style={{ textAlign: "center" }}>{b}</td>{c.map((x, k) => <td key={k} style={{ textAlign: "center" }}>{x}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <div className="cap" style={{ marginTop: 10 }}>&lt;표 3-2&gt; 위험성 판단 (3단계 판단법)</div>
      <table className="tb" style={{ width: "100%" }}>
        <tbody>
          <tr><th colSpan={2}>위험성 수준</th><th>판단 기준</th><th style={{ width: "24mm" }}>허용 가능 판단 기준</th></tr>
          <tr><td style={{ textAlign: "center", color: "#c00" }}>상(빨강)</td><td style={{ textAlign: "center" }}>매우 높음</td><td>○ 근로자가 사망하거나 영구적 장애를 입을 수 있는 재해가 일어날 가능성이 있는 경우<br />○ 필요한 안전조치가 되어 있지 않고, 안전수칙, 작업표준 등이 없으며, 표시·표지가 부착되지 않음</td><td rowSpan={2} style={{ textAlign: "center" }}>허용 불가능</td></tr>
          <tr><td style={{ textAlign: "center", color: "#b8860b" }}>중(노랑)</td><td style={{ textAlign: "center" }}>중간</td><td>○ 휴업을 요하는 부상·질병의 발생 가능성이 있는 경우<br />○ 안전장치, 안전수칙 등은 마련되어 있으나, 근로자들이 작업불편 등으로 해제하거나 안전수칙을 무시할 가능성이 있음</td></tr>
          <tr><td style={{ textAlign: "center", color: "#157f3b" }}>하(초록)</td><td style={{ textAlign: "center" }}>매우 낮음</td><td>○ 휴업을 요하지 않는 부상·질병이 발생할 가능성이 있는 경우<br />○ 방호덮개, 안전장치 등이 설치되어 있으며, 근로자의 불안전한 행동에 대비한 안전조치가 전반적으로 잘 되어 있음</td><td style={{ textAlign: "center" }}>허용 가능</td></tr>
        </tbody>
      </table>
      <div className="ind3" style={{ marginTop: 10 }}>라. 위험성 결정은 &lt;표 4&gt;와 같이 결정한다.</div>
      <div className="cap">&lt;표 4&gt; 위험성 결정</div>
      <table className="tb" style={{ width: "100%" }}>
        <tbody>
          <tr><th colSpan={2}>위험 등급</th><th>관리 기준</th><th>개선방법</th></tr>
          <tr><td style={{ textAlign: "center" }}>6~9</td><td style={{ textAlign: "center" }}>상</td><td>작업을 지속하려면 즉시 개선이 필요한 상태</td><td>작업 중지 및 즉시 개선 (허용 불가능)</td></tr>
          <tr><td style={{ textAlign: "center" }}>3~4</td><td style={{ textAlign: "center" }}>중</td><td>안전보건대책을 수립하여 개선 필요한 상태</td><td>지속적인 안전개선 활동 실시 (위험 허용 불가능)</td></tr>
          <tr><td style={{ textAlign: "center" }}>1~2</td><td style={{ textAlign: "center" }}>하</td><td>근로자에게 유해위험 정보를 제공 및 교육</td><td>현 수준 유지 및 준수</td></tr>
        </tbody>
      </table>
    </>
  ));

  // 10쪽 4단계 + 제10조 + 제11조
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div className="ind1" style={{ fontWeight: 700 }}>4) &lt;4단계&gt; 감소대책 수립 및 실행</div>
      <div className="ind2">① 위험성의 크기가 3 이상인 유해위험요인에 대해서는 개선대책을 수립</div>
      <div className="ind2">② 유해위험요인별 개선대책은 현재의 안전조치를 고려하여 수립</div>
      <div className="ind2">③ 위험성 감소대책 실행 후 해당 공정 또는 작업의 위험성크기가 사전에 자체 설정한 허용 가능한 위험성의 범위 인지 확인</div>
      <div className="ind2">④ 위험성 감소대책 수립 시 다음의 순서를 고려하여 위험성감소를 위한 대책을 수립하여 실행</div>
      {["가. 위험한 작업의 폐지·변경, 유해위험물질 대체 등의 조치 또는 설계나 계획 단계에서 위험성을 제거 또는 저감하는 조치", "나. 연동장치, 환기장치 설치 등의 공학적 대책", "다. 사업장 작업절차서 정비 등의 관리적 대책", "라. 개인용 보호구의 사용"].map((t, i) => <div key={i} className="ind3">{t}</div>)}
      <div className="ind2">⑤ 중대재해, 중대산업사고 또는 심각한 질병이 발생할 우려가 있는 위험성으로서 수립한 위험성 감소대책의 실행에 많은 시간이 필요한 경우에는 즉시 잠정적인 조치 강구</div>
      <div className="ind2">⑥ 위험성평가 종료 후 남아 있는 유해위험요인에 대해서는 게시, 주지 등의 방법으로 근로자에게 알림</div>
      <p className="art"><b className="n">제10조(위험성평가의 공유)</b> 사업주는 구성원들이 알 수 있도록 위험성평가 방침, 추진목표 및 그 밖의 주지사항을 안전보건교육, 설명회, 사업장 게시, 서면 또는 전자적 방법 등으로 근로자에게 알려야 하며, 특히 사망 등 중대재해로 이어질 수 있는 유해·위험요인은 작업 전 안전점검회의(TBM) 등을 통해 상시 공유한다.</p>
      <p className="art"><b className="n">제11조(유의사항)</b> ① 위험성평가 담당자는 산업안전보건법 기타 요구사항에 적합한 상태인지를 확인하고 미달하고 있는 경우에는 사업주에게 보고한 후 위험성 수준이 높은 것부터 우선적으로 위험성 감소대책을 반영하여 개선한다.</p>
      <div className="box" style={{ margin: "6px 0" }}>
        <div style={{ fontWeight: 700, marginBottom: 3 }}>[ 감소대책 수립 시 주의사항 ]</div>
        <div>1. 새로운 위험성의 유무를 확인하고 위험성 감소조치 전의 위험성보다 커지지 않는가를 확인</div>
        <div>2. 작업자의 판단, 행동에만 의존하는 대책에 의한 조치, 위험성 감소의 근거가 불분명한 조치 등에 의해 위험성을 낮게 판단하고 있지 않은가를 확인</div>
        <div>3. 작업성·생산성에 지장이 없는지, 품질에 문제가 없는지 등을 의견청취에 의해 작업자에게 확인</div>
        <div>4. 각 단계에서는 현장에서의 노하우, 아이디어를 적극적으로 활용 (기술면, 비용면, 운영면 등을 고려한 현실성은 다음 단계에서 검토)</div>
      </div>
      <div className="ind1">② 사업주는 제1항에 따른 감소조치 결과 당해 위험성 감소조치가 충분하지 않다고 판단하는 경우에는 담당자에게 조치의 재검토를 지시할 수 있다.</div>
      <div className="ind1">③ 사업주는 감소대책을 수립 실행할 때 소요되는 예산을 지원하여야 한다.</div>
    </>
  ));

  // 11쪽 제12·13조
  add(false, (n) => (
    <>
      {H(n, rev)}
      <p className="art"><b className="n">제12조(기록 및 보존)</b> ① 위험성평가 기록은 출력하여 안전보건관리책임자에게 승인을 받는다.</p>
      <div className="ind1">② 위험성평가 기록은 우리 회사 안전보건 기록관련 규정에 준하여 보관하되 5년간 보관한다.</div>
      <div className="ind1">③ 위험성평가 기록물은 연 2회 정도 정기적으로 검토하고, 수정·보완이 필요한 경우에는 근로자의 의견을 반영한 후에 변경 여부를 결정하며, 모든 근로자가 알 수 있도록 배부 또는 게시한다.</div>
      <p className="art"><b className="n">제13조 관련 문서/양식</b></p>
      {["1) 위험성평가대상 목록 [서식 1]", "2) 안전보건상 위험정보 [서식 2]", "3) 정기 위험성평가표(빈도·강도법) [서식 3]", "4) 정기 위험성평가표(3단계판단법) [서식 4]", "5) 개선결과표 [서식 5]", "6) 수시 위험성평가표 [서식 6]", "7) 사업장 순회점검에 의한 유해·위험요인 조사표 [서식 7]", "8) 청취조사에 의한 유해·위험요인 조사표 [서식 8]", "9) 위험성평가 사전교육일지 [서식 9]", "10) 위험성평가 결과 전파교육일지 [서식 10]"].map((t, i) => <div key={i} className="ind1">{t}</div>)}
    </>
  ));

  // 서식 1 (가로)
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 1 ] 위험성평가대상 목록</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td colSpan={4} className="ttl" style={{ width: "62%" }}>위험성평가대상 목록</td>
            <th style={{ width: "10mm" }} rowSpan={2}>결<br />재</th><th>작 성</th><th>검 토</th><th>승 인</th>
          </tr>
          <tr><td colSpan={4} style={{ height: "14mm" }}>현장명 :</td><td style={{ height: "14mm" }}>{" "}</td><td>{" "}</td><td>{" "}</td></tr>
        </tbody>
      </table>
      <table style={{ width: "100%", marginTop: 4 }}>
        <tbody>
          <tr><th rowSpan={2} style={{ width: "12mm" }}>순서</th><th rowSpan={2}>평가대상작업 ‧ 공정</th><th colSpan={2}>유해위험기계기구 목록</th><th colSpan={2}>유해화학물질 목록</th><th rowSpan={2} style={{ width: "40mm" }}>비고</th></tr>
          <tr><th>설비명</th><th style={{ width: "16mm" }}>대수</th><th>물질명</th><th style={{ width: "24mm" }}>사용량</th></tr>
          {rrRows(9, 7, "12mm")}
        </tbody>
      </table>
    </>
  ));

  // 서식 2
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 2 ] 안전보건상 위험정보</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td rowSpan={2} className="ttl" style={{ width: "30%" }}>안전보건정보</td><th>회사명</th><td>{" "}</td><th>근로자수</th><td>{" "}</td><th>작성일</th><td>{" "}</td></tr>
          <tr><th>현장명</th><td>{" "}</td><th>평가자</th><td colSpan={3}>{" "}</td></tr>
        </tbody>
      </table>
      <table style={{ width: "100%", marginTop: 4 }}>
        <tbody>
          <tr><th rowSpan={2} style={{ width: "22mm" }}>공정명</th><th colSpan={2}>기계기구 및 설비</th><th colSpan={3}>유해화학 물질</th><th rowSpan={2}>기타 유해위험정보</th></tr>
          <tr><th>설비명</th><th style={{ width: "12mm" }}>수량</th><th>화학물질명</th><th style={{ width: "18mm" }}>취급량/일</th><th style={{ width: "18mm" }}>취급시간</th></tr>
          <tr>
            <td style={{ height: "100mm" }}>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td>
            <td style={{ verticalAlign: "top", width: "84mm", lineHeight: 1.4, fontSize: "8pt" }}>
              <div>○ 재해발생현황</div>
              <table style={{ width: "92%", margin: "3px 0 6px 6px" }}>
                <tbody>
                  <tr><th>구분</th><th>년</th><th>년</th><th>년</th></tr>
                  {["사망", "업무상 사고", "업무상 질병", "출퇴근"].map((t, i) => <tr key={i}><td style={{ textAlign: "center" }}>{t}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td></tr>)}
                </tbody>
              </table>
              <div>○ 아차사고 사례<br />-</div>
              <div>○ 교대작업 유무(유 <CB />, 무 <CB />) :</div>
              <div>○ 운반수단(기계 <CB />, 인력 <CB />)<br />-</div>
              <div>○ 안전작업허가증 필요작업 유무(유 <CB />, 무 <CB />)<br />-</div>
              <div>○ 중량물인력취급 시 단위 중량 (　　) kg<br />　취급형태(들기 <CB />, 밀기 <CB />, 끌기 <CB />)</div>
              <div>○ 작업환경측정 측정유무 (유 <CB />, 무 <CB />, 해당무 <CB />)<br />-</div>
              <div>○ 특별안전보건교육 실시 대상(유 <CB />, 무 <CB />)<br />-</div>
            </td>
          </tr>
        </tbody>
      </table>
    </>
  ));

  // 서식 3 / 6 공통 KRAS 표 머리
  const krasHead = (cols) => (
    <>
      <tr>
        <th rowSpan={2} style={{ width: "16mm" }}>공정명</th><th rowSpan={2} style={{ width: "18mm" }}>세부<br />작업명</th>
        <th colSpan={2}>유해위험요인 파악</th><th rowSpan={2} style={{ width: "22mm" }}>관련근거<br />(법적기준)</th>
        <th rowSpan={2} style={{ width: "30mm" }}>현재의<br />안전보건조치</th><th rowSpan={2} style={{ width: "12mm" }}>평가<br />척도</th>
        <th colSpan={3}>현재위험성</th><th rowSpan={2} style={{ width: "30mm" }}>위험성<br />감소대책</th><th rowSpan={2} style={{ width: "13mm" }}>개선후<br />위험성</th>
        <th rowSpan={2} style={{ width: "15mm" }}>개선<br />예정일</th><th rowSpan={2} style={{ width: "13mm" }}>완료일</th><th rowSpan={2} style={{ width: "14mm" }}>담당자</th><th rowSpan={2} style={{ width: "13mm" }}>코드<br />번호</th>
      </tr>
      <tr>
        <th style={{ width: "14mm" }}>위험<br />분류</th><th style={{ width: "34mm" }}>위험발생 상황 및 결과</th>
        <th style={{ width: "11mm" }}>가능성<br />(빈도)</th><th style={{ width: "11mm" }}>중대성<br />(강도)</th><th style={{ width: "11mm" }}>위험성</th>
      </tr>
    </>
  );

  // 서식 3
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 3 ] 정기 위험성평가표(빈도·강도법)</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 4 }}>
        <div style={{ fontSize: "17pt", fontWeight: 400 }}>위험성평가(KRAS)</div>
        <Approval labels={["작 성", "검 토", "검 토", "승 인"]} />
      </div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td style={{ width: "42mm", height: "9mm" }}>평가일시 :</td><td className="ttl" style={{ fontSize: "12pt" }}>위험성평가</td><th style={{ width: "20mm" }}>참여자</th><td style={{ width: "68mm" }}>{" "}</td></tr>
        </tbody>
      </table>
      <table style={{ width: "100%", marginTop: 3 }}>
        <tbody>{krasHead()}{rrRows(6, 15, "12mm")}</tbody>
      </table>
    </>
  ));

  // 서식 4
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 4 ] 정기 위험성평가표(3단계판단법)</div>
      <div style={{ margin: "4px 0 6px", fontSize: "10pt" }}>■ 평가대상 : <span style={{ display: "inline-block", width: "55mm", borderBottom: "1px solid #444" }} />　■ 실시 일자 : <span style={{ display: "inline-block", width: "40mm", borderBottom: "1px solid #444" }} />　■ 평가자 : <span style={{ display: "inline-block", width: "40mm", borderBottom: "1px solid #444" }} /></div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><th style={{ width: "12mm" }}>번호</th><th>유해·위험요인 파악<br />(위험한 상황과 결과)</th><th style={{ width: "26mm" }}>위험성의 수준<br />(상,중,하)</th><th style={{ width: "62mm" }}>개선대책</th><th style={{ width: "20mm" }}>개선<br />예정일</th><th style={{ width: "20mm" }}>개선<br />완료일</th><th style={{ width: "20mm" }}>담당자</th><th style={{ width: "30mm" }}>관련근거<br />(선택사항)</th></tr>
          {[1, 2, 3, 4, 5, 6].map(i => (
            <tr key={i}>
              <td style={{ textAlign: "center", height: "21mm" }}>{i}</td><td>{" "}</td>
              <td style={{ textAlign: "center", lineHeight: 1.35 }}><CB /> <CB /> <CB /><br />상 중 하</td>
              <td>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  ));

  // 서식 5
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 5 ] 개선결과표</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td style={{ border: "none" }} /><th style={{ width: "28mm" }}>코드번호</th><td style={{ width: "50mm" }}>{" "}</td></tr>
        </tbody>
      </table>
      <table style={{ width: "100%", marginTop: 3 }}>
        <tbody>
          <tr><td colSpan={8} className="ttl" style={{ fontSize: "15pt" }}>위험성평가 개선결과</td></tr>
          <tr><th style={{ width: "20mm" }}>공 정</th><td>{" "}</td><th style={{ width: "24mm" }}>세부작업</th><td>{" "}</td><th style={{ width: "20mm" }}>완료일</th><td>{" "}</td><th style={{ width: "20mm" }}>담당자</th><td>{" "}</td></tr>
          <tr><th style={{ height: "21mm" }}>문제점</th><td colSpan={3}>{" "}</td><th>개선내용</th><td colSpan={3}>{" "}</td></tr>
          <tr><th colSpan={4}>개선 전</th><th colSpan={4}>개선 후</th></tr>
          <tr><td colSpan={4} style={{ height: "56mm" }}>{" "}</td><td colSpan={4}>{" "}</td></tr>
        </tbody>
      </table>
    </>
  ));

  // 서식 6
  add(true, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 6 ] 수시 위험성평가표</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 4 }}>
        <div style={{ fontSize: "17pt", fontWeight: 400 }}>위험성평가(KRAS)</div>
        <Approval labels={["작 성", "검 토", "검 토", "승 인"]} />
      </div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "38mm", height: "9mm" }}>평가일시 :</td>
            <th style={{ width: "20mm" }}>평가 분류</th><td style={{ width: "18mm" }}><CB /> 수시</td>
            <th style={{ width: "24mm" }}>평가 세부분류</th>
            <td style={{ fontSize: "8pt", lineHeight: 1.45 }}>
              <CB /> 사업장 건설물의 설치·이전·변경 또는 해체　<CB /> 기계·기구, 설비, 원재료 등의 신규 도입 또는 변경　<CB /> 건설물, 기계·기구, 설비 등의 정비 또는 보수<br />
              <CB /> 작업방법 또는 작업절차의 신규 도입 또는 변경　<CB /> 중대산업사고 또는 산업재해 발생　<CB /> 그 밖에 사업주가 필요하다고 판단한 경우
            </td>
            <th style={{ width: "16mm" }}>참여자</th><td style={{ width: "40mm" }}>{" "}</td>
          </tr>
        </tbody>
      </table>
      <table style={{ width: "100%", marginTop: 3 }}>
        <tbody>
          <tr>
            <th rowSpan={2} style={{ width: "18mm" }}>공정명</th><th rowSpan={2} style={{ width: "20mm" }}>세부<br />작업명</th>
            <th colSpan={2}>유해위험요인 파악</th><th rowSpan={2} style={{ width: "36mm" }}>현재의<br />안전보건조치</th><th rowSpan={2} style={{ width: "12mm" }}>평가<br />척도</th>
            <th colSpan={3}>현재위험성</th><th rowSpan={2} style={{ width: "34mm" }}>위험성<br />감소대책</th><th rowSpan={2} style={{ width: "13mm" }}>개선후<br />위험성</th>
            <th rowSpan={2} style={{ width: "15mm" }}>개선<br />예정일</th><th rowSpan={2} style={{ width: "13mm" }}>완료일</th><th rowSpan={2} style={{ width: "14mm" }}>담당자</th><th rowSpan={2} style={{ width: "13mm" }}>코드<br />번호</th>
          </tr>
          <tr>
            <th style={{ width: "14mm" }}>위험<br />분류</th><th style={{ width: "36mm" }}>위험발생 상황 및 결과</th>
            <th style={{ width: "11mm" }}>가능성<br />(빈도)</th><th style={{ width: "11mm" }}>중대성<br />(강도)</th><th style={{ width: "11mm" }}>위험성</th>
          </tr>
          {rrRows(6, 14, "13mm")}
        </tbody>
      </table>
    </>
  ));

  // 서식 7
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 7 ] 사업장 순회점검에 의한 유해위험요인 조사표</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td colSpan={6} className="ttl">사업장 순회점검에 의한 유해·위험요인 조사표</td></tr>
          <tr><th style={{ width: "24mm" }}>실시방법</th><td colSpan={5}>위험성평가 수행자가 정기적으로 사업장을 순회점검하고 이 조사표를 사용하여 유해·위험요인을 찾음</td></tr>
          <tr><th>공정(작업명)</th><td colSpan={3}>{" "}</td><th style={{ width: "20mm" }}>작성자</th><td style={{ width: "30mm" }}>{" "}</td></tr>
          <tr><th>수행일시</th><td colSpan={3}>{" "}</td><th>확인자</th><td>{" "}</td></tr>
          <tr><th>현장 작업자</th><td colSpan={5} style={{ height: "10mm" }}>{" "}</td></tr>
          <tr><td colSpan={6} style={{ fontWeight: 700 }}><CB /> 유해·위험요인 조사</td></tr>
          <tr><th colSpan={5}>유해위험작업</th><th>질병의 위험</th></tr>
          <tr><th colSpan={2}>작업내용</th><th>장소</th><th>위험정도<br />(상중하)</th><th>사고유형</th><th>질병유형</th></tr>
          {Array.from({ length: 10 }).map((_, i) => <tr key={i}><td colSpan={2} style={{ height: "9.5mm" }}>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td></tr>)}
          <tr>
            <td colSpan={4} style={{ fontSize: "8pt", lineHeight: 1.6 }}>
              <b>사고의 유형</b><br />① 떨어짐　⑨ 감전<br />② 넘어짐　⑩ 폭발, 파열<br />③ 깔림　⑪ 화재<br />④ 부딪힘　⑫ 불균형 및 무리한동작<br />⑤ 맞음　⑬ 이상온도, 물체접촉<br />⑥ 무너짐　⑭ 화학물질 누출접촉<br />⑦ 끼임　⑮ 기타<br />⑧ 절단, 베임, 찔림
            </td>
            <td colSpan={2} style={{ fontSize: "8pt", lineHeight: 1.6, verticalAlign: "top" }}><b>질병의 유형</b><br />① 진폐　② 중독　③ 난청<br />④ 요통　⑤ 기타</td>
          </tr>
        </tbody>
      </table>
    </>
  ));

  // 서식 8
  add(false, (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 8 ] 청취조사에 의한 유해위험요인 조사표</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td colSpan={5} className="ttl">청취조사에 의한 유해·위험요인 조사표</td></tr>
          <tr><th style={{ width: "24mm" }}>실시방법</th><td colSpan={4}>위험성평가 수행자가 현장 근로자와 면담을 통해 직접 경험한 유해·위험요인을 찾음</td></tr>
          <tr><th>공정(작업명)</th><td colSpan={2}>{" "}</td><th style={{ width: "20mm" }}>작성자</th><td style={{ width: "34mm" }}>{" "}</td></tr>
          <tr><th>수행일시</th><td colSpan={2}>{" "}</td><th>확인자</th><td>{" "}</td></tr>
          <tr><th>현장 작업자</th><td colSpan={4} style={{ height: "10mm" }}>{" "}</td></tr>
          {[1, 2, 3].map(i => <React.Fragment key={i}><tr><td colSpan={5} style={{ fontWeight: 700, background: "#f6f6f6" }}>경험담 {i}</td></tr><tr><td colSpan={5} style={{ height: "23mm" }}>{" "}</td></tr></React.Fragment>)}
          <tr><td colSpan={5} style={{ fontSize: "8pt" }}>* 경험담은 육하원칙(누가, 언제, 어디서, 무엇을, 어떻게, 왜)에 따라 작성</td></tr>
          <tr><th colSpan={2}>근로자 의견<br /><span style={{ fontWeight: 400, fontSize: "8pt" }}>* 유해·위험 경험의 원인과 반성할 점</span></th><th colSpan={3}>수행자 의견<br /><span style={{ fontWeight: 400, fontSize: "8pt" }}>* 경험에 대한 조언</span></th></tr>
          <tr><td colSpan={2} style={{ height: "60mm" }}>{" "}</td><td colSpan={3}>{" "}</td></tr>
        </tbody>
      </table>
    </>
  ));

  // 서식 9, 10 (교육일지)
  const eduLog = (no, title, items) => (n) => (
    <>
      {H(n, rev)}
      <div style={{ fontWeight: 800, margin: "0 0 4px" }}>[ 서식 {no} ] {title}</div>
      <table style={{ width: "100%" }}>
        <tbody>
          <tr><td colSpan={8} className="ttl">{title}</td></tr>
          <tr><th style={{ width: "22mm" }}>사업장명</th><td colSpan={3}>{" "}</td><th style={{ width: "22mm" }}>교육방법</th><td colSpan={3}><CB /> 강의(시청각)　<CB /> 현장　<CB /> 기타(　　　)</td></tr>
          <tr><th>교육일자</th><td colSpan={3}>{" "}</td><th>교육시간</th><td colSpan={3}>{" "}</td></tr>
          <tr><th>교육강사</th><td colSpan={3}>{" "}</td><th>교육장소</th><td colSpan={3}>{" "}</td></tr>
          <tr><th rowSpan={3}>교육인원</th><th colSpan={2}>구분</th><th>계</th><th>남</th><th>여</th><th colSpan={2}>교육미참석사유</th></tr>
          <tr><th colSpan={2}>교육 대상자 수</th><td>{" "}</td><td>{" "}</td><td>{" "}</td><td colSpan={2} rowSpan={2}>{" "}</td></tr>
          <tr><th colSpan={2}>교육 실시자 수</th><td>{" "}</td><td>{" "}</td><td>{" "}</td></tr>
          <tr><th>교육내용</th><td colSpan={7} style={{ height: "30mm", lineHeight: 1.8 }}>{items.map((t, i) => <div key={i}>○ {t}</div>)}</td></tr>
          <tr><th colSpan={8}>&lt; 참석자 명단 &gt;</th></tr>
          <tr><th style={{ width: "12mm" }}>연번</th><th style={{ width: "22mm" }}>직종</th><th style={{ width: "26mm" }}>성명</th><th>서명</th><th style={{ width: "12mm" }}>연번</th><th style={{ width: "22mm" }}>직종</th><th style={{ width: "26mm" }}>성명</th><th>서명</th></tr>
          {Array.from({ length: 10 }).map((_, i) => <tr key={i}><td style={{ textAlign: "center", height: "8.5mm" }}>{i + 1}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td><td style={{ textAlign: "center" }}>{i + 11}</td><td>{" "}</td><td>{" "}</td><td>{" "}</td></tr>)}
        </tbody>
      </table>
    </>
  );
  add(false, eduLog(9, "위험성평가 사전교육일지", ["「위험성평가」를 위한 사업주의 방침과 추진목표", "「위험성평가」를 위한 사전준비 및 유해·위험요인 파악 방법", "유해·위험요인에 대한 위험성 결정방법", "위험성 감소대책 수립 및 실행의 절차와 기록유지 방법"]));
  add(false, eduLog(10, "위험성평가 결과 전파교육일지", ["위험성평가 실시 결과(잔류 위험성)에 따른 조치의 내용", "위험성평가 추가 감소대책 수립 및 실행에 대한 내용", "위험성평가 결과 고위험성(중등급 이상/6점 이상) 분류대장 작업 및 수립된 감소대책에 대한 이행 방법"]));

  return <div className="rrd">{out}</div>;
};

// ── 화면 ──
const RiskRuleView = ({ onNav, role, currentUser }) => {
  const isAdminLv = ["admin", "ceo", "hs_chief", "safety"].includes(role);
  const [base, setBase] = React.useState({ reviewer: "", approver: "", responsible: "", sigReviewer: "", sigApprover: "" });
  const [v, setV] = React.useState(() => {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(RR_LS + "_" + ((currentUser && currentUser.id) || "x")) || "{}"); } catch (e) { s = {}; }
    return { siteName: "", rev: "", dateW: "", dateR: "", dateA: "", writer: "", manager: "", depts: [{}, {}, {}, {}, {}], ...s };
  });
  const [sites, setSites] = React.useState([]);
  const [adminOpen, setAdminOpen] = React.useState(false);
  const [busy, setBusy] = React.useState("");
  const [msg, setMsg] = React.useState("");
  const docRef = React.useRef(null);
  const lsKey = RR_LS + "_" + ((currentUser && currentUser.id) || "x");

  React.useEffect(() => {
    fetch("/api/settings/risk_rule_base").then(x => x.json()).then(d => { if (d && d.value) setBase(b => ({ ...b, ...d.value })); }).catch(() => {});
    Promise.all([
      Promise.resolve(window.WV_API && window.WV_API.getSites ? window.WV_API.getSites() : []),
      Promise.resolve(window.WV_API && window.WV_API.getHQs ? window.WV_API.getHQs() : []),
    ]).then(([l, h]) => {
      const arr = Array.isArray(l) ? l : [];
      setSites(window.WV_PERMS ? window.WV_PERMS.filterSitesByAssignment(arr, currentUser, Array.isArray(h) ? h : []) : arr);
    }).catch(() => {});
  }, []);

  const upd = (patch) => setV(p => { const n = { ...p, ...patch }; try { localStorage.setItem(lsKey, JSON.stringify(n)); } catch (e) {} return n; });
  const setDept = (i, f, val) => upd({ depts: v.depts.map((d, j) => (j === i ? { ...d, [f]: val } : d)) });

  // 사업장이 1곳뿐이면 자동 선택
  React.useEffect(() => {
    if (!v.siteName && sites.length === 1) upd({ siteName: sites[0].사업장명 || sites[0].name || "" });
  }, [sites]);

  const dv = { rev: rrFmt(v.rev), dateW: rrFmt(v.dateW), dateR: rrFmt(v.dateR), dateA: rrFmt(v.dateA) };
  const docVals = { ...v, ...dv };

  const filled = [!!v.siteName, !!v.rev, !!v.writer, (!!v.manager || (v.depts || []).some(d => d && (d.dept || d.names)))].filter(Boolean).length;

  const print = () => {
    if (!docRef.current) return;
    if (!v.siteName || !v.rev) {
      if (!window.confirm("사업장명이나 착수일이 비어 있습니다. 이대로 전체를 인쇄할까요?")) return;
    }
    const html = docRef.current.innerHTML;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>위험성평가 규정${v.siteName ? "_" + v.siteName : ""}</title><style>${RR_CSS}body{margin:0}</style></head><body>${html}</body></html>`);
    d.close();
    const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 3000); };
    const imgs = Array.from(d.images || []);
    let left = imgs.filter(i => !i.complete).length;
    if (!left) setTimeout(go, 300);
    else imgs.forEach(i => { if (!i.complete) { const done = () => { left -= 1; if (left <= 0) setTimeout(go, 200); }; i.onload = done; i.onerror = done; } });
    setMsg("인쇄 창이 열리면 '모든 페이지'(" + RR_TOTAL_PAGES + "쪽)로 출력하세요.");
  };

  const saveBase = async (nb) => {
    setBusy("save"); setMsg("");
    try {
      const res = await fetch("/api/settings/risk_rule_base", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: nb }) });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || "저장 실패(" + res.status + ")"); }
      setBase(nb); setMsg("본사 설정을 저장했습니다.");
    } catch (e) { setMsg("저장하지 못했습니다: " + (e.message || e)); }
    setBusy("");
  };
  const upSig = async (key, file) => {
    if (!file) return;
    setBusy(key); setMsg("");
    try {
      const up = await window.WV_API.uploadFile(file);
      if (!up || up.error || !up.url) throw new Error((up && up.error) || "업로드 실패");
      await saveBase({ ...base, [key]: up.url });
    } catch (e) { setMsg("서명 이미지를 올리지 못했습니다: " + (e.message || e)); }
    setBusy("");
  };

  const lbl = { fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)", display: "block", margin: "10px 0 4px" };
  const inp = { width: "100%", border: "1px solid var(--line)", borderRadius: 8, padding: "7px 9px", fontSize: 13.5, fontFamily: "inherit", boxSizing: "border-box", background: "var(--bg-elev)", color: "var(--fg)" };
  const card = { background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", marginBottom: 12 };
  const step = (n, t) => <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800, fontSize: 14, marginBottom: 4 }}><span style={{ background: "#4f46e5", color: "#fff", width: 22, height: 22, borderRadius: 11, display: "inline-grid", placeItems: "center", fontSize: 12 }}>{n}</span>{t}</div>;

  return (
    <div className="content" style={{ maxWidth: 1500 }}>
      <style>{RR_CSS}</style>
      <div className="bcr" onClick={() => onNav({ name: "risk-assessment" })} style={{ marginBottom: 6 }}><Icon name="arrow-left" size={14} /> 위험성평가</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">위험성평가 규정 작성·출력</h1>
          <div className="content-sub">노란색으로 표시된 곳만 입력하면 규정 전체({RR_TOTAL_PAGES}쪽)가 자동으로 완성됩니다. 나머지 내용은 고치지 마세요.</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(300px, 380px) 1fr", gap: 18, alignItems: "start" }}>
        {/* 왼쪽: 입력 */}
        <div style={{ position: "sticky", top: 70, maxHeight: "calc(100vh - 90px)", overflowY: "auto", paddingRight: 4 }}>
          <div style={{ ...card, background: "#eef2ff", borderColor: "#c7d2fe", fontSize: 13, lineHeight: 1.7, color: "#312e81" }}>
            <b>이렇게 하세요</b><br />
            1. 아래 노란 칸 4가지만 입력합니다.<br />
            2. 오른쪽에서 전체 {RR_TOTAL_PAGES}쪽을 확인합니다.<br />
            3. <b>「전체 인쇄」</b>를 눌러 <b>모든 쪽</b>을 출력합니다. (일부만 출력하지 마세요)<br />
            4. 작성·검토·승인 서명을 하고, 사업장에 <b>5년간 보관</b>합니다.
          </div>

          <div style={card}>
            {step(1, "사업장명")}
            <input style={inp} list="rr-sites" value={v.siteName} onChange={e => upd({ siteName: e.target.value })} placeholder="사업장명을 선택하거나 입력" />
            <datalist id="rr-sites">{sites.map(s => <option key={s.id} value={s.사업장명 || s.name} />)}</datalist>
          </div>

          <div style={card}>
            {step(2, "날짜")}
            <label style={lbl}>착수일 (표지·쪽 머리·제개정 이력에 모두 들어갑니다)</label>
            <input type="date" min="2000-01-01" max="2099-12-31" style={inp} value={v.rev} onChange={e => upd({ rev: rrSafeDate(e.target.value) })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
              {[["dateW", "작성일"], ["dateR", "검토일"], ["dateA", "승인일"]].map(([k, t]) => (
                <div key={k}><label style={{ ...lbl, fontSize: 11.5 }}>{t}</label><input type="date" min="2000-01-01" max="2099-12-31" style={{ ...inp, padding: "6px 4px", fontSize: 12 }} value={v[k]} onChange={e => upd({ [k]: rrSafeDate(e.target.value) })} /></div>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 5 }}>작성일·검토일·승인일을 비워 두면 착수일과 같은 날짜로 들어갑니다.</div>
          </div>

          <div style={card}>
            {step(3, "작성자")}
            <input style={inp} value={v.writer} onChange={e => upd({ writer: e.target.value })} placeholder="작성자 성명 (표지·제개정 이력)" />
          </div>

          <div style={card}>
            {step(4, "위험성평가 조직표 (제4조)")}
            <label style={lbl}>위험성평가 담당자 성명</label>
            <input style={inp} value={v.manager} onChange={e => upd({ manager: e.target.value })} placeholder="담당자 성명" />
            <label style={lbl}>부서와 근로자 (최대 5개 부서)</label>
            {(v.depts || []).slice(0, 5).map((d, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 6, marginBottom: 6 }}>
                <input style={inp} value={d.dept || ""} onChange={e => setDept(i, "dept", e.target.value)} placeholder={"부서명 " + (i + 1)} />
                <input style={inp} value={d.names || ""} onChange={e => setDept(i, "names", e.target.value)} placeholder="근로자 성명" />
              </div>
            ))}
          </div>

          <div style={{ ...card, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12.5, color: "var(--fg-3)" }}>입력 {filled}/4 완료 · 입력한 내용은 이 컴퓨터에 자동 저장됩니다.</div>
            <button className="btn btn-primary" onClick={print} style={{ justifyContent: "center", padding: "11px 14px", fontSize: 15 }}>
              <Icon name="printer" size={16} /> 전체 인쇄 ({RR_TOTAL_PAGES}쪽)
            </button>
            <div style={{ fontSize: 12, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "7px 10px", lineHeight: 1.6 }}>
              인쇄 창에서 <b>페이지 범위를 '전체'</b>로 두세요. 인쇄 창의 「PDF로 저장」을 고르면 파일로도 보관할 수 있습니다.
            </div>
            {msg && <div style={{ fontSize: 12.5, color: msg.includes("못") ? "#b91c1c" : "#166534" }}>{msg}</div>}
          </div>

          {isAdminLv && (
            <div style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setAdminOpen(o => !o)}>
                <b style={{ fontSize: 13.5 }}>본사 설정 (관리자만)</b><span style={{ color: "var(--fg-3)" }}>{adminOpen ? "접기" : "열기"}</span>
              </div>
              {adminOpen && (
                <div>
                  <div style={{ fontSize: 12, color: "var(--fg-3)", margin: "6px 0 0", lineHeight: 1.6 }}>모든 사업장 규정에 똑같이 들어가는 본사 검토자·승인자 이름과 서명입니다. 한 번만 설정하면 됩니다.</div>
                  {[["reviewer", "검토자 성명"], ["approver", "승인자 성명"], ["responsible", "안전보건관리책임자 성명 (비우면 승인자와 같음)"]].map(([k, t]) => (
                    <div key={k}><label style={lbl}>{t}</label><input style={inp} value={base[k] || ""} onChange={e => setBase(b => ({ ...b, [k]: e.target.value }))} /></div>
                  ))}
                  {[["sigReviewer", "검토자 서명 이미지"], ["sigApprover", "승인자 서명 이미지"]].map(([k, t]) => (
                    <div key={k}>
                      <label style={lbl}>{t} (선택)</label>
                      {base[k] && <img src={base[k]} alt="" style={{ height: 36, display: "block", marginBottom: 4, background: "#fff", border: "1px solid var(--line)" }} />}
                      <input type="file" accept="image/*" onChange={e => upSig(k, e.target.files[0])} disabled={!!busy} style={{ fontSize: 12 }} />
                      {base[k] && <button className="btn btn-secondary btn-sm" style={{ marginLeft: 6 }} onClick={() => saveBase({ ...base, [k]: "" })}>지우기</button>}
                    </div>
                  ))}
                  <button className="btn btn-primary btn-sm" style={{ marginTop: 12 }} disabled={!!busy} onClick={() => saveBase(base)}>{busy === "save" ? "저장 중…" : "본사 설정 저장"}</button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 오른쪽: 전체 미리보기 */}
        <div style={{ background: "#e9ecf1", borderRadius: 12, padding: "14px 10px", overflowX: "auto" }}>
          <div style={{ fontSize: 12.5, color: "var(--fg-3)", textAlign: "center", marginBottom: 8 }}>미리보기 · 전체 {RR_TOTAL_PAGES}쪽 (노란 칸은 아직 입력하지 않은 곳)</div>
          <div ref={docRef} style={{ zoom: 0.78, width: "fit-content", margin: "0 auto" }}>
            <RiskRuleDoc v={docVals} base={base} />
          </div>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { RiskRuleView });
