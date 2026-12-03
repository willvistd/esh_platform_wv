// 윌앤비전 - 위험성평가란? (안내문)
//   · 위험성평가 하위메뉴 '위험성평가란?'에서 열림(nav: risk-guide)
//   · 정의 · 실시방법(6하원칙) · 과태료 · 개정 타임라인 · 자주 묻는 질문
//   · 소유자 제공 안내문(메일 서식)을 플랫폼용으로 정리: 계정표·외부 이미지·바로가기 버튼 제외
const RiskGuideView = ({ onNav }) => {
  const RED = "#e8483c", INK = "#191c20", SUB = "#3b4149", GRAY = "#6b7280";
  const cellH = { border: "1px solid #dbe7f3", background: "#f1f6fb", padding: "16px 8px", fontSize: 17, fontWeight: 800, color: INK, textAlign: "center", width: 96, verticalAlign: "middle", whiteSpace: "nowrap" };
  const cellB = { border: "1px solid #dbe7f3", background: "#fff", padding: "16px 20px", fontSize: 15.5, color: SUB, lineHeight: 1.65, verticalAlign: "middle" };
  const h2 = { fontSize: 23, fontWeight: 800, color: INK, lineHeight: 1.3, margin: "40px 0 14px" };
  const sixRows = [
    ["누가", <>현장의 유해·위험요인을 잘 아는 <b style={{ color: RED }}>실제 작업하는 관리감독자와 현장 근로자</b>가 참여합니다.<br /><span style={{ fontSize: 13.5, color: GRAY }}>사업장 담당자가 실시하며, 파견 사업장은 고객사(사용사업주)가 실시하고 당사 직원은 참여합니다.</span></>],
    ["언제", <><b style={{ color: RED }}>신규 사업장</b>은 작업 시작 전, <b style={{ color: RED }}>운영 중인 사업장</b>은 매년 1회 정기평가, 설비·작업이 바뀌면 <b style={{ color: RED }}>작업 전 수시평가</b>를 합니다.</>],
    ["어디에서", <>본사, 지사, 도급 사업장 등 <b style={{ color: RED }}>윌앤비전 전 사업장</b>입니다.<br /><span style={{ fontSize: 13.5, color: GRAY }}>내/외근 업무와 출퇴근 상황의 위험 가능성도 포함합니다.</span></>],
    ["무엇을", <>작업 중 사망·부상·질병을 일으킬 수 있는 <b style={{ color: RED }}>유해·위험요인</b>을 빠짐없이 찾습니다.</>],
    ["어떻게", <><b style={{ color: RED }}>통합 안전보건 플랫폼</b>에서 윌앤비전 규정 서식으로 작성하고, 결과는 교육·게시·회의로 알린 뒤 <b style={{ color: INK }}>3년간</b> 보관합니다.</>],
    ["왜", <>2027. 1. 1.부터 평가·참여·공유·기록 위반은 <b style={{ color: RED }}>과태료</b> 대상이기 때문입니다.</>],
  ];
  const fines = [["평가 실시", "최대 1,000만원"], ["근로자 및 근로자대표 참여", "최대 500만원"], ["결과 공유", "최대 500만원"], ["기록 보존(3년)", "최대 300만원"]];
  const timeline = [
    { d: "2026. 2. 19.", t: "법 개정 공포", s: "과태료 신설", on: false },
    { d: "2026. 6. 1.", t: "개정 법 시행", s: "제36조", on: false },
    { d: "2027. 1. 1.", t: "50명 이상 부과", s: "대상: 윌앤비전", on: true },
    { d: "2028. 1. 1.", t: "50명 미만 부과", s: "대상: KBCI·동부캐리어·윌비모터스", on: true },
  ];
  const faqs = [
    ["사무직 위주라 위험한 작업이 없는데도 해야 하나요?", <>네. 업종과 직무에 관계없이 <b style={{ color: INK }}>모든 사업장이 대상</b>입니다. 사무실 내 넘어짐, 장시간 컴퓨터 작업, 외근 중 교통사고 등도 평가 대상입니다.</>],
    ["고객사가 이미 위험성평가를 하는 도급(용역) 사업장도 해야 하나요?", <>네. <b style={{ color: INK }}>고객사(도급인)와 당사(수급인) 모두 실시 의무</b>가 있습니다. 각각 실시하거나 공동으로 실시할 수 있으며, 공동 실시할 때도 당사 직원이 참여하고 결과를 보관해야 합니다.</>],
    ["파견 직원만 근무하는 사업장은 따로 할 일이 없나요?", <>실시는 고객사(사용사업주)가 하지만, <b style={{ color: INK }}>당사 직원이 평가에 참여하고 결과를 공유받았는지</b> 확인해 주세요.</>],
    ["새로 개시하는 사업장은 언제 해야 하나요?", <>해당 사업장에서 <b style={{ color: INK }}>작업을 시작하기 전까지 최초평가</b>를 실시하고, 이후 매년 1회 이상 정기평가를 실시합니다.</>],
    ["수시평가는 어떤 경우에 하나요?", <>설비·원재료를 새로 들이거나 바꿀 때, 작업 방법·절차가 바뀔 때, 산업재해가 발생했을 때 <b style={{ color: INK }}>관련 작업을 시작하기 전까지</b> 실시합니다.</>],
    ["근로자 참여와 결과 공유는 어떻게 증빙하나요?", <>플랫폼의 <b style={{ color: INK }}>위험성평가 회의록, 개선결과 사진대지, 결과 전파교육 기록</b>으로 남기면 됩니다. 참석자 서명이 있는 명단도 함께 보관해 주세요.</>],
  ];

  return (
    <div className="content" style={{ maxWidth: 860 }}>
      <div className="bcr" onClick={() => onNav({ name: "dashboard" })}><Icon name="arrow-left" size={14} /> 대시보드</div>
      <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", boxShadow: "var(--shadow)" }}>
        <div style={{ height: 5, background: RED }} />
        <div style={{ padding: "36px clamp(18px, 6vw, 68px) 44px", wordBreak: "keep-all" }}>

          {/* 정의 */}
          <div style={{ fontWeight: 800, color: RED, fontSize: 15 }}>산업안전보건법 제36조(위험성평가의 실시)</div>
          <div style={{ marginTop: 10, fontSize: 34, fontWeight: 800, color: INK, lineHeight: 1.25 }}>위험성평가란?</div>
          <div style={{ marginTop: 14, fontSize: 16, color: SUB, lineHeight: 1.7 }}>
            사업장의 <b style={{ color: INK }}>유해·위험요인을 찾아내어</b> 그것이 부상이나 질병으로 이어질 <b style={{ color: INK }}>위험성의 크기를 판단</b>하고,
            <b style={{ color: INK }}> 감소대책을 세워 실행</b>하는 일련의 과정입니다. 근로자가 참여해 함께 위험을 찾고, 결과를 공유·기록하는 것까지가 하나의 평가입니다.
          </div>
          <div style={{ marginTop: 18, padding: "16px 18px", background: "#fff5f4", border: "1px solid #f6c9c4", borderRadius: 10, fontSize: 16, color: INK, lineHeight: 1.6 }}>
            <b style={{ color: RED }}>2027년 1월 1일부터</b> 위험성평가 위반은 <b style={{ color: RED }}>과태료</b>입니다. 평가를 하지 않은 경우뿐 아니라 <b>근로자 참여·결과 공유·기록 보존</b>을 빠뜨려도 과태료 대상입니다.
          </div>

          {/* 6하원칙 */}
          <div style={h2}>위험성평가, 이렇게 하세요</div>
          <div style={{ fontSize: 15.5, color: SUB, lineHeight: 1.6, marginBottom: 14 }}>직무와 관계없이 <b style={{ color: INK }}>모든 사업장이 대상</b>이며, 본사와 지사도 예외가 없습니다.</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>
            {sixRows.map(([k, v]) => (
              <tr key={k}><td style={cellH}>{k}</td><td style={cellB}>{v}</td></tr>
            ))}
          </tbody></table>

          {/* 플랫폼에서 작성 */}
          <div style={h2}>플랫폼에서 작성하세요</div>
          <div style={{ fontSize: 16, color: SUB, lineHeight: 1.7 }}>
            부서별·사업장별로 달랐던 서식을 <b style={{ color: INK }}>2027년부터 윌앤비전 위험성평가 규정의 서식</b>으로 통일합니다. 규정은 사업장 기준에 맞게 수정하여 사용하시면 됩니다.
          </div>
          <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => onNav({ name: "risk-assessment" })}>
            위험성평가 서류 작성하러 가기 →
          </button>

          {/* 과태료 */}
          <div style={h2}>과태료 적용 안내</div>
          <table style={{ width: "100%", borderCollapse: "collapse", borderTop: "1px solid #e5e7eb" }}><tbody>
            {fines.map(([k, v]) => (
              <tr key={k}>
                <td style={{ borderBottom: "1px solid #e5e7eb", padding: "11px 0", fontSize: 16, color: INK, fontWeight: 700 }}>{k}</td>
                <td style={{ borderBottom: "1px solid #e5e7eb", padding: "11px 0", fontSize: 16, color: RED, fontWeight: 800, textAlign: "right" }}>{v}</td>
              </tr>
            ))}
          </tbody></table>
          <div style={{ marginTop: 8, fontSize: 13.5, color: GRAY, lineHeight: 1.6 }}>금액은 최대치이며 항목별로 부과되고, 위반 횟수에 따라 가중됩니다.</div>

          {/* 타임라인 */}
          <div style={{ display: "flex", gap: 10, marginTop: 28, flexWrap: "wrap" }}>
            {timeline.map((t) => (
              <div key={t.d} style={{ flex: "1 1 150px", minWidth: 140 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ fontSize: 11, color: t.on ? RED : INK }}>●</span>
                  <span style={{ flex: 1, height: 1, background: "#191c20" }} />
                </div>
                <div style={{ marginTop: 8, fontSize: 18, fontWeight: 800, color: t.on ? RED : INK }}>{t.d}</div>
                <div style={{ fontSize: 13.5, color: GRAY, marginTop: 2 }}>{t.t}</div>
                <div style={{ fontSize: 12.5, color: "#9aa1ab" }}>{t.s}</div>
              </div>
            ))}
          </div>

          {/* FAQ */}
          <div style={h2}>자주 묻는 질문</div>
          <div style={{ borderTop: "1px solid #191c20" }}>
            {faqs.map(([q, a], i) => (
              <div key={i} style={{ borderBottom: "1px solid #e5e7eb", padding: "14px 0" }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: RED, flexShrink: 0 }}>Q</span>
                  <span style={{ fontSize: 16.5, fontWeight: 700, color: INK, lineHeight: 1.6 }}>{q}</span>
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 5 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: "#9aa1ab", flexShrink: 0 }}>A</span>
                  <span style={{ fontSize: 15.5, color: SUB, lineHeight: 1.65 }}>{a}</span>
                </div>
              </div>
            ))}
          </div>

          {/* 근거 */}
          <div style={{ marginTop: 34, paddingTop: 10, borderTop: "1px solid #e5e7eb", fontSize: 12.5, color: "#9aa1ab", lineHeight: 1.5 }}>
            근거: 산업안전보건법 제36조·제175조(2026. 2. 19. 개정) 및 같은 법 시행령 과태료 부과기준
          </div>
        </div>
      </div>
    </div>
  );
};
Object.assign(window, { RiskGuideView });
