// 윌앤비전 - Category list / Post detail / Compose page

// ─── Category view (list of posts in a category)
// 글·자료를 고칠 수 있는 사람: 관리자급, 교육 담당, 본인이 올린 것(서버 guardPostEdit 와 같은 기준). 지우기는 시스템 관리자만
const WV_canEditPost = (p) => {
  let u = null; try { u = JSON.parse(localStorage.getItem("wv_user") || "null"); } catch (e) {}
  if (!u || !p) return false;
  if (["admin", "safety", "ceo", "hs_chief", "edu"].includes(u.role)) return true;
  return !!(window.WV_DATA.can[u.role] || {}).upload && !!p.authorId && String(p.authorId) === String(u.id);
};
const CategoryView = ({ catId, view, onNav, onCompose, role, currentUser, categories, initDept, initSub }) => {
  const D = window.WV_DATA;
  // 백엔드에서 가져온 categories 우선, 없으면 D.categories fallback
  const allCategories = (categories && categories.length > 0) ? categories : D.categories;
  const cat = allCategories.find(c => c.id === catId);
  if (!cat) return <div className="content"><h1>카테고리를 찾을 수 없습니다.</h1></div>;
  const can = D.can[role] || D.can["staff"];

  // 🎯 종사자 의견 청취 카테고리는 일반 게시판 대신 전용 폼/관리 화면으로 분기
  // id 또는 name 둘 다 허용 (안전망)
  if (cat.id === "worker-feedback" || cat.name === "종사자 의견 청취") {
    // admin/safety는 관리 화면, 그 외는 작성 폼
    if (can.approve) {
      return <WorkerFeedbackList onNav={onNav} role={role} />;
    }
    return <WorkerFeedbackForm onNav={onNav} currentUser={currentUser} />;
  }

  // 🎯 자료실(library) 타입: 안전보건표지·포스터 → 썸네일 카드 그리드
  if (cat.type === "library") {
    return <LibraryView cat={cat} onNav={onNav} role={role} currentUser={currentUser} initDept={initDept} initSub={initSub} />;
  }
  const [filter, setFilter] = React.useState("all");
  const [sort, setSort] = React.useState("recent");
  const [allPosts, setAllPosts] = React.useState([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    // 이 카테고리 게시글만 스코프로 로드 (예전엔 모든 카테고리 게시글+base64 썸네일을 통째로 불러와 느렸음)
    window.WV_API.getPosts(catId).then(data => {
      setAllPosts(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [catId]);

  let posts = allPosts.filter(p => p.categoryId === catId && p.status !== "deleted");
  if (filter === "pinned") posts = posts.filter(p => p.pinned);
  if (filter === "mustread") posts = posts.filter(p => p.mustRead);
  if (filter === "due") posts = posts.filter(p => p.dueAt);
  if (sort === "recent") posts = [...posts].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (sort === "due")    posts = [...posts].sort((a, b) => (new Date(a.dueAt || "2099-01-01")) - (new Date(b.dueAt || "2099-01-01")));
  if (sort === "views")  posts = [...posts].sort((a, b) => (b.views||0) - (a.views||0));
  posts = [...posts.filter(p => p.pinned), ...posts.filter(p => !p.pinned)];

  if (loading) return (
    <div className="content" style={{ display:"flex", alignItems:"center", justifyContent:"center", height:300 }}>
      <span className="login-spinner" style={{ width:32, height:32 }} /> &nbsp; 게시글 불러오는 중...
    </div>
  );

  return (
    <div className="content">
      <div className="bcr" onClick={() => onNav({ name: "dashboard" })}>
        <Icon name="arrow-left" size={14} /> 대시보드
      </div>

      <div className="content-hd">
        <div>
          <h1 className="content-title">{cat.name}</h1>
          <div className="content-sub">{cat.desc}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <span className="meta">자료 {posts.length}건</span>
          </div>
        </div>
        {role === "admin" && (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" onClick={() => onCompose(cat.id)}>
              <Icon name="plus" size={14} /> 새 게시글
            </button>
          </div>
        )}
      </div>

      {/* filters */}
      <div className="cat-filters">
        <div className="filter-group">
          {[
            { id: "all", label: "전체" },
            { id: "pinned", label: "공지/고정" },
            { id: "mustread", label: "필독" },
            { id: "due", label: "마감 있는 자료" },
          ].map(f => (
            <button key={f.id} className={"filter-btn" + (filter === f.id ? " active" : "")} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ width: 120 }}><KSelect style={{ padding: "6px 30px 6px 12px" }} value={sort} onChange={setSort} options={[
          { value: "recent", label: "최신순" },
          { value: "due", label: "마감일순" },
          { value: "views", label: "조회순" },
        ]} /></div>
        <div className="view-toggle">
          <button className={view === "list" ? "active" : ""} title="리스트" onClick={() => window.__setView?.("list")}><Icon name="list" size={14} /></button>
          <button className={view === "card" ? "active" : ""} title="카드"  onClick={() => window.__setView?.("card")}><Icon name="grid" size={14} /></button>
        </div>
      </div>

      {/* List or grid */}
      {view === "card" ? (
        <div className="post-grid">
          {posts.map(p => <PostCard key={p.id} post={p} onClick={() => onNav({ name: "post", id: p.id })} />)}
        </div>
      ) : (
        <div className="card post-list">
          <div className="post-list-hd">
            <div className="col-no">번호</div>
            <div>제목</div>
            <div className="col-attach">첨부</div>
            <div className="col-author">작성자</div>
            <div>등록일</div>
            <div className="col-views">조회수</div>
          </div>
          {posts.length === 0 && (
            <div style={{padding: 60, textAlign: "center", color: "var(--fg-3)"}}>해당 조건의 게시글이 없습니다.</div>
          )}
          {posts.map((p, idx) => (
            <PostRow key={p.id} post={p} no={posts.length - idx} onClick={() => onNav({ name: "post", id: p.id })} />
          ))}
        </div>
      )}

      <style>{`
        .bcr {
          display: inline-flex; align-items: center; gap: 6px;
          color: var(--fg-3); font-size: 13px; margin-bottom: 18px;
          cursor: pointer; padding: 4px 0;
        }
        .bcr:hover { color: var(--fg); }

        .cat-filters {
          display: flex; align-items: center; gap: 10px;
          padding: 14px 0;
          border-bottom: 1px solid var(--line);
          margin-bottom: 16px;
          flex-wrap: wrap;
        }
        .filter-group { display: flex; gap: 4px; }
        .filter-btn {
          padding: 6px 12px; height: 30px;
          border-radius: var(--r-md);
          background: transparent; color: var(--fg-3);
          border: 1px solid transparent;
          font-size: 12.5px; font-weight: 500;
        }
        .filter-btn:hover { background: var(--bg-sunk); color: var(--fg-2); }
        .filter-btn.active { background: var(--fg); color: var(--bg-elev); }
        [data-mood="warm"] .filter-btn.active { background: var(--primary); color: var(--primary-fg); }

        .view-toggle {
          display: flex; padding: 2px;
          background: var(--bg-sunk); border-radius: var(--r-md);
        }
        .view-toggle button {
          width: 28px; height: 28px; padding: 0;
          background: transparent; border: 0;
          color: var(--fg-3);
          border-radius: calc(var(--r-md) - 2px);
          display: grid; place-items: center;
        }
        .view-toggle button.active { background: var(--bg-elev); color: var(--fg); box-shadow: var(--shadow); }

        .post-list { padding: 0; overflow: hidden; }
        .post-list-hd, .post-row {
          display: grid;
          grid-template-columns: 56px 1fr 56px 100px 108px 80px;
          align-items: center;
          gap: 12px;
          padding: 12px 18px;
          font-size: 13px;
        }
        .post-list-hd .col-no, .post-row .col-no { text-align: center; color: var(--fg-4); font-variant-numeric: tabular-nums; }
        .post-list-hd .col-attach, .post-row .col-attach { text-align: center; }
        .post-list-hd .col-views, .post-row .col-views { text-align: right; font-variant-numeric: tabular-nums; }
        .attach-emoji { font-size: 14px; line-height: 1; }
        @media (max-width: 620px) {
          .post-list-hd, .post-row { grid-template-columns: 44px 1fr 44px 96px; gap: 8px; padding: 12px 14px; }
          .col-author, .col-views { display: none; }
        }
        .post-list-hd {
          color: var(--fg-4); font-size: 11.5px; font-weight: 600;
          text-transform: uppercase; letter-spacing: 0.04em;
          border-bottom: 1px solid var(--line);
          background: var(--bg-sunk);
        }
        [data-mood="technical"] .post-list-hd { font-family: var(--font-mono); }
        .post-row {
          cursor: pointer;
          border-bottom: 1px solid var(--line-2);
        }
        .post-row:last-child { border-bottom: 0; }
        .post-row:hover { background: var(--bg-sunk); }
        .post-row[data-pinned="true"] { background: color-mix(in oklab, var(--primary) 3%, var(--bg-elev)); }
        .post-row[data-pinned="true"]:hover { background: color-mix(in oklab, var(--primary) 6%, var(--bg-sunk)); }

        .post-title-line {
          display: flex; align-items: center; gap: 8px;
          font-weight: 500;
        }
        .post-title-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .pin-ico { color: var(--primary); flex-shrink: 0; }
        .pin-ico-empty { width: 16px; height: 16px; }

        .post-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 14px;
        }
        .post-card {
          background: var(--bg-elev); border: 1px solid var(--line);
          border-radius: var(--r-lg); padding: 18px 20px;
          cursor: pointer;
          display: flex; flex-direction: column; gap: 10px;
          min-height: 180px;
          transition: transform .25s ease, box-shadow .25s ease;
        }
        .post-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-lg); }
        .post-card-title { font-weight: 600; font-size: 15px; line-height: 1.4; flex: 1; }
        [data-mood="warm"] .post-card-title { font-weight: 500; }
        .post-card-foot { display: flex; justify-content: space-between; color: var(--fg-3); font-size: 12px; }
      `}</style>
    </div>
  );
};

// 첨부파일 개수 — 백엔드는 attachments를 JSON 문자열로 저장하므로 파싱 필요.
// 배열이면 그대로 length, 문자열이면 JSON.parse 시도, 실패 시 0.
function countAttachments(att) {
  if (Array.isArray(att)) return att.length;
  if (typeof att === "string" && att.trim()) {
    try {
      const parsed = JSON.parse(att);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch { return 0; }
  }
  return 0;
}

const PostRow = ({ post, no, onClick }) => {
  const hasAttach = countAttachments(post.attachments) > 0;
  return (
    <div className="post-row" data-pinned={post.pinned} onClick={onClick}>
      <div className="col-no">{post.pinned ? <Icon name="pin" size={13} className="pin-ico" /> : no}</div>
      <div className="post-title-line">
        <span className="post-title-text">{post.title}</span>
        {post.priority === "urgent" && <PriorityChip priority="urgent" />}
        {post.mustRead && !post.readByMe && <span className="chip chip-primary">필독</span>}
      </div>
      <div className="col-attach">{hasAttach ? <span className="attach-emoji" title="첨부파일 있음">📎</span> : ""}</div>
      <div className="meta col-author">{post.author}</div>
      <div className="meta">{KOSHORTDATE(post.createdAt)}</div>
      <div className="meta col-views">{(post.views || 0).toLocaleString()}</div>
    </div>
  );
};

const PostCard = ({ post, onClick }) => (
  <article className="post-card" onClick={onClick}>
    <div style={{display: "flex", justifyContent: "space-between"}}>
      <div style={{display: "flex", gap: 6}}>
        {post.pinned && <Icon name="pin" size={14} style={{color: "var(--primary)"}} />}
        <PriorityChip priority={post.priority} />
        {post.mustRead && <span className="chip chip-primary">필독</span>}
      </div>
      <span className="meta"><Icon name="paperclip" size={11} /> {post.attachments?.length || 0}</span>
    </div>
    <div className="post-card-title">{post.title}</div>
    <div className="post-card-foot">
      <span>{post.author} · {KOSHORTDATE(post.createdAt)}</span>
      <span>{post.dueAt ? (() => {
        const d = Math.round((new Date(post.dueAt) - window.WV_DATA.today) / 86400000);
        return d > 0 ? `D-${d}` : d === 0 ? "D-DAY" : `D+${Math.abs(d)}`;
      })() : `${post.views} 조회`}</span>
    </div>
  </article>
);

// ─── Post detail
// 조회수 중복 방지 — 이 브라우저가 오늘 이미 본 글이면 true, 아니면 기록 후 false
function _viewedToday(postId) {
  try {
    const key = "wv_viewed_posts";
    const map = JSON.parse(localStorage.getItem(key) || "{}");
    const d = new Date(); d.setHours(0, 0, 0, 0);
    const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (map[postId] === today) return true;
    map[postId] = today;
    localStorage.setItem(key, JSON.stringify(map));
    return false;
  } catch (e) { return false; }
}

const PostDetail = ({ postId, onNav, role }) => {
  const D = window.WV_DATA;
  const can = D.can[role] || D.can["staff"];
  const [post, setPost] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [submitOpen, setSubmitOpen] = React.useState(false);

  React.useEffect(() => {
    window.WV_API.getPosts().then(data => {
      const found = data.find(p => String(p.id) === String(postId));
      // 조회수 +1 — 단, 같은 브라우저에서 같은 글은 하루 1회만 카운트(중복 방지).
      if (found) {
        const dup = _viewedToday(postId);
        setPost({ ...found, views: (found.views || 0) + (dup ? 0 : 1) });
        if (!dup) window.WV_API.incrementView?.(postId);
      } else {
        setPost(null);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [postId]);

  if (loading) return (
    <div className="content" style={{ display:"flex", alignItems:"center", justifyContent:"center", height:300 }}>
      <span className="login-spinner" style={{ width:32, height:32 }} /> &nbsp; 불러오는 중...
    </div>
  );
  if (!post) return <div className="content"><h1>게시글을 찾을 수 없습니다.</h1></div>;

  const cat = D.categories.find(c => c.id === post.categoryId);
  const days = post.dueAt ? Math.round((new Date(post.dueAt) - D.today) / 86400000) : null;
  const submissionsForThis = D.submissions.filter(s => s.postId === post.id);

  let attachments = [];
  try {
    if (post.attachments) {
      if (typeof post.attachments === "string") {
        try {
          const parsed = JSON.parse(post.attachments);
          if (Array.isArray(parsed)) {
            attachments = parsed;
          }
        } catch {
          // 구형 형식: URL 목록 (줄바꿈/쉼표 구분)
          attachments = post.attachments.split(/[\n,]/).map(u => u.trim()).filter(Boolean).map(url => ({
            name: url.split("/").pop() || "파일",
            url,
          }));
        }
      } else if (Array.isArray(post.attachments)) {
        attachments = post.attachments;
      }
    }
  } catch(e) {}

  return (
    <div className="content" style={{ maxWidth: 1080 }}>
      <div className="bcr" onClick={() => onNav({ name: "category", id: post.categoryId })}>
        <Icon name="arrow-left" size={14} /> {cat?.name}
      </div>

      <div className="post-doc">

      {/* Header */}
      <header style={{ borderBottom: "1px solid var(--line)", paddingBottom: 28, marginBottom: 28 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          {post.pinned && <span className="chip chip-primary"><Icon name="pin" size={11} /> 공지</span>}
          {post.mustRead && <span className="chip chip-warning">필독</span>}
        </div>
        <h1 className="content-title" style={{ fontSize: 32 }}>{post.title}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 18, flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", gap: 18, color: "var(--fg-3)", fontSize: 13, flexWrap: "wrap" }}>
            <span><b style={{ color: "var(--fg-2)" }}>{post.author || post.authorName}</b> · {post.dept}</span>
            <span><Icon name="calendar" size={12} /> 게시 {String(post.createdAt).slice(0,10)}</span>
            {post.dueAt && (
              <span style={{ color: days < 0 ? "var(--danger)" : days <= 3 ? "var(--urgent)" : "var(--fg-3)" }}>
                <Icon name="clock" size={12} /> 마감 {post.dueAt}
                {days > 0 && <> · <b>D-{days}</b> ({days}일 남음)</>}
                {days === 0 && <> · <b style={{ color: "var(--urgent)" }}>D-DAY</b> (오늘 마감)</>}
                {days < 0 && <> · <b style={{ color: "var(--danger)" }}>D+{Math.abs(days)}</b> (마감 {Math.abs(days)}일 지남)</>}
              </span>
            )}
          </div>
          {WV_canEditPost(post) && (
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => onNav({ name: "post-edit", id: post.id, data: post })}>
                <Icon name="edit" size={12} /> 수정
              </button>
              {role === "admin" && <button className="btn btn-secondary btn-sm" onClick={async () => {
                if (!confirm("이 게시글을 삭제할까요? 지우면 되돌릴 수 없습니다.")) return;
                try {
                  const rowId = post.rowNumber || post.id;
                  if (rowId) await window.WV_API.deletePost(rowId);
                } catch(e) { alert("삭제하지 못했습니다. " + (e.message || "")); return; }
                onNav({ name: "category", id: post.categoryId });
              }}>
                <Icon name="trash" size={12} /> 삭제
              </button>}
            </div>
          )}
        </div>
      </header>

      {/* Body */}
      <article className="post-body">
        {(post.content || post.body || "").split("\n").map((line, i) => <p key={i}>{line || "\u00A0"}</p>)}
      </article>

      {/* Attachments */}
      {attachments.length > 0 && (
        <section style={{ marginTop: 36 }}>
          <SectionHd title={`첨부 자료 (${attachments.length})`} sub="파일명을 클릭하여 다운로드합니다." />
          <div className="card attachments">
            {attachments.map((a, i) => (
              <div key={i} className="attach-row">
                <div className="attach-icon"><Icon name="file" size={18} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="attach-name">{a.name || a.url}</div>
                </div>
                <a href={window.WV_fileDl ? window.WV_fileDl(a.url, a.name) : a.url} target="_blank" rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm">
                  <Icon name="download" size={12} /> 열기
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Submission section */}
      {post.submissions && (
        <section style={{ marginTop: 36 }}>
          <SectionHd
            title="이행사항 제출"
            sub="아래에 작성한 양식을 업로드하여 제출합니다."
            action={
              <div className="meta" style={{textAlign: "right"}}>
                전사 제출률<br />
                <b style={{ color: "var(--fg)", fontSize: 16 }}>{post.submissions.received} / {post.submissions.target}</b>
                <span style={{ marginLeft: 6 }}>({Math.round(post.submissions.received / post.submissions.target * 100)}%)</span>
              </div>
            }
          />
          <div className="card" style={{ padding: 20 }}>
            <div className="progress" style={{ marginBottom: 18 }}>
              <div style={{ width: `${post.submissions.received / post.submissions.target * 100}%` }} />
            </div>
            {can.submit ? (
              <button className="btn btn-primary btn-lg" onClick={() => setSubmitOpen(true)}>
                <Icon name="upload" size={14} /> 제출 양식 업로드
              </button>
            ) : (
              <div className="meta"><Icon name="lock" size={12} /> 제출 권한이 없는 계정입니다.</div>
            )}

            {/* recent submissions for this post */}
            {submissionsForThis.length > 0 && (
              <div style={{ marginTop: 22 }}>
                <div className="meta" style={{ marginBottom: 8 }}>최근 제출 ({submissionsForThis.length})</div>
                <div className="sub-mini-list">
                  {submissionsForThis.map(s => (
                    <div key={s.id} className="sub-mini-row">
                      <div className="activity-avatar">{s.submitter[0]}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{s.dept} · {s.submitter}</div>
                        <div className="meta">{s.file}</div>
                      </div>
                      <StatusChip status={s.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}



      {submitOpen && <SubmitModal post={post} role={role} onClose={() => setSubmitOpen(false)} />}

      </div>{/* .post-doc */}

      <style>{`
        .post-doc {
          background: #ffffff;
          border: 1px solid var(--line);
          border-radius: var(--r-lg);
          box-shadow: var(--shadow);
          padding: 40px 48px 48px;
          margin-top: 4px;
        }
        .post-body { font-size: 16px; line-height: 1.7; color: var(--fg-2); max-width: 720px; }
        .post-body p { margin: 0 0 12px; }

        .attachments { padding: 6px 0; }
        .attach-row {
          display: flex; align-items: center; gap: 14px;
          padding: 14px 18px;
          border-bottom: 1px solid var(--line-2);
        }
        .attach-row:last-child { border-bottom: 0; }
        .attach-icon {
          width: 38px; height: 44px; flex-shrink: 0;
          background: var(--bg-sunk); border-radius: 6px;
          display: grid; place-items: center;
          color: var(--fg-3);
        }
        .attach-name { font-weight: 500; font-size: 13.5px; }

        .sub-mini-list { display: flex; flex-direction: column; }
        .sub-mini-row {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 0;
          border-top: 1px solid var(--line-2);
        }
      `}</style>
    </div>
  );
};

const CommentRow = ({ who, dept, when, text }) => (
  <div style={{ display: "flex", gap: 10, padding: "12px 0", borderBottom: "1px solid var(--line-2)" }}>
    <div className="activity-avatar">{who[0]}</div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 13 }}>
        <b>{who}</b> <span className="meta">· {dept} · {when}</span>
      </div>
      <div style={{ fontSize: 13.5, lineHeight: 1.55, marginTop: 4 }}>{text}</div>
    </div>
  </div>
);

// ─── Submit modal (upload)
const SubmitModal = ({ post, role, onClose }) => {
  const [file, setFile] = React.useState(null);
  const [memo, setMemo] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [dept, setDept] = React.useState(() => (window.WV_DATA.depts || [])[0] || "");
  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
  };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-hd">
          <div>
            <div className="meta">이행사항 제출</div>
            <h2 style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 600 }}>{post.title}</h2>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          <div
            className={"dropzone" + (dragging ? " dragging" : "")}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => document.getElementById("submit-file-input")?.click()}
          >
            <Icon name="upload" size={28} />
            <div style={{ fontWeight: 600, marginTop: 10 }}>파일을 끌어다 놓거나 클릭하여 선택</div>
            <div className="meta" style={{ marginTop: 4 }}>지원: XLSX, PDF, ZIP (최대 50MB)</div>
            {file && (
              <div className="file-pill" onClick={(e) => e.stopPropagation()}>
                <Icon name="file" size={14} />
                {file.name}
                <button onClick={() => setFile(null)}><Icon name="x" size={12} /></button>
              </div>
            )}
            <input id="submit-file-input" type="file" hidden onChange={(e) => setFile(e.target.files[0])} />
          </div>

          <div className="field" style={{ marginTop: 18 }}>
            <label className="field-label">제출 부서</label>
            <KSelect value={dept} onChange={setDept} options={window.WV_DATA.depts} />
          </div>
          <div className="field">
            <label className="field-label">메모 (선택)</label>
            <textarea className="field-textarea" placeholder="검토자에게 전달할 메모를 작성하세요" value={memo} onChange={e => setMemo(e.target.value)} />
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn btn-secondary" onClick={onClose}>취소</button>
          <button className="btn btn-primary" disabled={!file} onClick={onClose}><Icon name="check" size={14} /> 제출하기</button>
        </div>

        <style>{`
          .dropzone {
            border: 2px dashed var(--line); border-radius: var(--r-lg);
            padding: 36px; text-align: center; color: var(--fg-3);
            cursor: pointer;
            transition: all .2s ease;
          }
          .dropzone:hover, .dropzone.dragging { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }
          .file-pill {
            display: inline-flex; align-items: center; gap: 6px;
            margin-top: 14px;
            padding: 6px 6px 6px 10px;
            background: var(--bg-elev); border: 1px solid var(--line);
            border-radius: 999px; font-size: 12px; color: var(--fg);
          }
          .file-pill button { background: transparent; border: 0; padding: 4px; border-radius: 50%; display: grid; place-items: center; color: var(--fg-3); }
        `}</style>
      </div>
    </div>
  );
};

// ─── 파일 첨부 컴포넌트
const FileAttacher = ({ files, onFilesChange, onRawFiles }) => {
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState("");
  const inputRef = React.useRef(null);

  const uploadFiles = async (fileList) => {
    const arr = Array.from(fileList);
    if (!arr.length) return;
    setUploading(true);
    setUploadError("");
    try {
      const results = await Promise.all(arr.map(async (file) => {
        // 큰 파일은 Supabase 직접 업로드(Vercel 4.5MB 제한 우회) — WV_API.uploadFile이 자동 분기
        const r = await window.WV_API.uploadFile(file);
        if (!r || r.error || !r.url) throw new Error((r && r.error) || "업로드 실패");
        return r;
      }));
      onFilesChange([...files, ...results.map(r => ({ name: r.name, url: r.url }))]);
      if (typeof onRawFiles === "function") onRawFiles(arr);   // 원본 File 전달(썸네일 자동 생성용)
    } catch(e) {
      setUploadError(e.message || "업로드 실패. 파일 크기와 네트워크를 확인하세요.");
    }
    setUploading(false);
  };

  const removeFile = (i) => onFilesChange(files.filter((_, j) => j !== i));

  // 드래그 앤 드롭으로 파일 순서 변경
  const [dragIndex, setDragIndex] = React.useState(null);
  const [dragOverIndex, setDragOverIndex] = React.useState(null);
  const handleDragStart = (i) => (e) => {
    setDragIndex(i);
    e.dataTransfer.effectAllowed = "move";
    // 일부 브라우저 호환 (드래그 이미지 살리기)
    try { e.dataTransfer.setData("text/plain", String(i)); } catch (_) {}
  };
  const handleDragOver = (i) => (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== i) setDragOverIndex(i);
  };
  const handleDragLeave = () => setDragOverIndex(null);
  const handleDrop = (i) => (e) => {
    e.preventDefault();
    e.stopPropagation();   // 부모 드롭존 onDrop으로 전파 막기
    if (dragIndex == null || dragIndex === i) {
      setDragIndex(null); setDragOverIndex(null);
      return;
    }
    const next = [...files];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(i, 0, moved);
    onFilesChange(next);
    setDragIndex(null);
    setDragOverIndex(null);
  };
  const handleDragEnd = () => { setDragIndex(null); setDragOverIndex(null); };

  return (
    <div>
      <div
        className="attach-drop-area"
        onClick={() => inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add("drag-over"); }}
        onDragLeave={e => e.currentTarget.classList.remove("drag-over")}
        onDrop={e => {
          e.preventDefault();
          e.currentTarget.classList.remove("drag-over");
          uploadFiles(e.dataTransfer.files);
        }}
      >
        {uploading ? (
          <>
            <span className="login-spinner" style={{ width: 20, height: 20 }} />
            <span style={{ marginLeft: 10, fontSize: 13 }}>업로드 중...</span>
          </>
        ) : (
          <>
            <Icon name="paperclip" size={16} />
            <span style={{ fontWeight: 600, fontSize: 13, marginLeft: 8 }}>내 PC에서 파일 선택</span>
            <span className="meta" style={{ marginLeft: 8 }}>또는 여기로 드래그</span>
          </>
        )}
      </div>
      <input ref={inputRef} type="file" multiple hidden onChange={e => uploadFiles(e.target.files)} />

      {uploadError && (
        <div style={{ color: "var(--danger)", fontSize: 12, marginTop: 6 }}>{uploadError}</div>
      )}

      {files.length > 0 && (
        <div className="attach-file-list">
          {files.map((f, i) => (
            <div key={i}
              className={
                "attach-file-row drag-row" +
                (dragIndex === i ? " is-dragging" : "") +
                (dragOverIndex === i && dragIndex !== i ? " drop-target" : "")
              }
              draggable={true}
              onDragStart={handleDragStart(i)}
              onDragOver={handleDragOver(i)}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop(i)}
              onDragEnd={handleDragEnd}
            >
              {/* 드래그 핸들 (좌측) */}
              <span className="drag-handle" title="끌어서 순서 변경">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
                  <circle cx="4" cy="3" r="1.3"/><circle cx="10" cy="3" r="1.3"/>
                  <circle cx="4" cy="7" r="1.3"/><circle cx="10" cy="7" r="1.3"/>
                  <circle cx="4" cy="11" r="1.3"/><circle cx="10" cy="11" r="1.3"/>
                </svg>
              </span>
              <Icon name="file" size={14} style={{ color: "var(--primary)", flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div>
              </div>
              <button className="btn btn-ghost btn-sm" title="삭제" onClick={() => removeFile(i)}>
                <Icon name="x" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <style>{`
        .attach-drop-area {
          display: flex; align-items: center;
          border: 1.5px dashed var(--line);
          border-radius: var(--r-md);
          padding: 12px 16px;
          cursor: pointer;
          color: var(--fg-3);
          transition: all .15s ease;
          user-select: none;
        }
        .attach-drop-area:hover, .attach-drop-area.drag-over {
          border-color: var(--primary);
          background: var(--primary-soft);
          color: var(--primary);
        }
        .attach-file-list {
          margin-top: 8px;
          border: 1px solid var(--line-2);
          border-radius: var(--r-md);
          overflow: hidden;
        }
        /* 드래그 핸들 + 시각 효과 (드래그로 순서 변경) */
        .drag-handle {
          display: inline-flex; align-items: center; justify-content: center;
          width: 22px; height: 22px; flex-shrink: 0;
          color: var(--fg-4);
          cursor: grab;
          border-radius: 4px;
          transition: color .15s, background .15s;
        }
        .drag-handle:hover { color: var(--primary); background: var(--bg-sunk); }
        .drag-handle:active { cursor: grabbing; }
        .drag-row.is-dragging {
          opacity: 0.4;
          background: var(--bg-sunk);
        }
        .drag-row.drop-target {
          border-top: 3px solid var(--primary) !important;
          background: color-mix(in oklab, var(--primary) 6%, transparent);
        }
        .attach-file-row {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 12px;
          border-bottom: 1px solid var(--line-2);
          background: var(--bg-elev);
          font-size: 13px;
        }
        .attach-file-row:last-child { border-bottom: 0; }
      `}</style>
    </div>
  );
};

// 기존 첨부파일 문자열 파싱 (JSON 또는 URL 목록)
const parseAttachments = (str) => {
  if (!str) return [];
  try {
    const p = JSON.parse(str);
    if (Array.isArray(p)) return p;
  } catch {}
  return str.split(/[\n,]/).map(u => u.trim()).filter(Boolean).map(url => ({
    name: url.split("/").pop() || "파일", url,
  }));
};

// ─── Compose (write/upload) — 신규 + 수정 겸용
const Compose = ({ catId, editPost, onCancel, onSubmit, role, categories }) => {
  const D = window.WV_DATA;
  const isEdit = !!editPost;
  // 라이브 DB 카테고리 우선(없으면 하드코딩 fallback) — 자료실 등 DB에만 있는 카테고리도 인식
  const allCats = (categories && categories.length > 0) ? categories : D.categories;
  const [form, setForm] = React.useState({
    categoryId: editPost?.categoryId || catId || allCats[0]?.id || "",
    title: editPost?.title || "",
    body: editPost?.content || "",
    pinned: editPost?.pinned === "true" || editPost?.pinned === true || false,
    mustRead: editPost?.mustRead === "true" || editPost?.mustRead === true || false,
    priority: editPost?.priority || "normal",
    dueAt: editPost?.dueAt || "",
    hasSubmission: editPost?.hasSubmission === "true" || editPost?.hasSubmission === true || false,
    submissionTarget: Number(editPost?.submissionTarget) || 100,
    files: parseAttachments(editPost?.attachments),
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState("");

  const update = (k, v) => setForm(s => ({ ...s, [k]: v }));

  const buildPayload = () => ({
    title: form.title,
    content: form.body,
    categoryId: form.categoryId,
    priority: form.priority || "normal",
    dueAt: form.dueAt || "",
    pinned: form.pinned ? "true" : "",
    mustRead: form.mustRead ? "true" : "",
    hasSubmission: form.hasSubmission ? "true" : "",
    submissionTarget: form.hasSubmission ? (form.submissionTarget || 0) : "",
    attachments: form.files.length > 0 ? JSON.stringify(form.files) : "",
  });

  const handleSubmit = async () => {
    if (!form.title.trim()) { setSubmitError("제목을 입력해주세요."); return; }
    if (!form.body.trim()) { setSubmitError("내용을 입력해주세요."); return; }
    setSubmitting(true);
    setSubmitError("");
    try {
      let result;
      if (isEdit) {
        result = await window.WV_API.updatePost(editPost.id, buildPayload());
        if (result && result.post) {
          onSubmit(form.categoryId);
        } else {
          setSubmitError("수정 실패: " + (result?.error || "다시 시도해주세요."));
        }
      } else {
        const user = JSON.parse(localStorage.getItem("wv_user") || "{}");
        result = await window.WV_API.addPost({
          ...buildPayload(),
          authorId: user.id || "",
          authorName: (window.WV_ACTOR?.get(user)) || user.name || "",
        });
        if (result && result.post) {
          onSubmit(form.categoryId);
        } else {
          setSubmitError("게시 실패: " + (result?.error || "다시 시도해주세요."));
        }
      }
    } catch (err) {
      setSubmitError("저장하지 못했습니다. " + (err.message || "잠시 후 다시 시도해주세요."));
    }
    setSubmitting(false);
  };

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <div className="bcr" onClick={onCancel}>
        <Icon name="arrow-left" size={14} /> 취소
      </div>
      <h1 className="content-title">{isEdit ? "게시글 수정" : "새 게시글 작성"}</h1>
      <div className="content-sub">자료를 업로드하거나 이행 양식을 게시할 수 있습니다.</div>

      <div className="card" style={{ padding: 28, marginTop: 24 }}>
        <div className="field">
          <label className="field-label">카테고리</label>
          <div className="field-input" style={{ background: "var(--bg-sunk)", color: "var(--fg-2)", cursor: "default" }}>
            {allCats.find(c => String(c.id) === String(form.categoryId))?.name || "(선택된 게시판)"}
          </div>
        </div>

        <div className="field">
          <label className="field-label">제목</label>
          <input className="field-input" placeholder="예: 2026년 2분기 정기 안전보건교육" value={form.title} onChange={e => update("title", e.target.value)} />
        </div>

        <div className="field">
          <label className="field-label">내용</label>
          <textarea className="field-textarea" placeholder="자료 안내 및 이행 기준을 작성하세요" value={form.body} onChange={e => update("body", e.target.value)} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="field">
            <label className="field-label">중요도</label>
            <KSelect value={form.priority} onChange={v => update("priority", v)} options={[
              { value: "normal", label: "일반" },
              { value: "high", label: "중요" },
              { value: "urgent", label: "긴급" },
            ]} />
          </div>
          <div className="field">
            <label className="field-label">마감일 (선택)</label>
            <KDate block className="field-input" value={form.dueAt} onChange={e => update("dueAt", e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label className="field-label">게시 옵션 <span style={{ fontSize: 11, fontWeight: 400, color: "var(--fg-3)", marginLeft: 6 }}>(클릭으로 켜고 끄기)</span></label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Check
              icon="pin" label="상단 고정 (공지)"
              desc="게시판 상단에 항상 표시"
              color="#3b82f6"
              checked={!!form.pinned} onChange={v => update("pinned", v)} />
            <Check
              icon="flag" label="필독 처리"
              desc="확인 전까지 강조 표시"
              color="#f59e0b"
              checked={!!form.mustRead} onChange={v => update("mustRead", v)} />
            <Check
              icon="upload" label="이행 제출 받기"
              desc="사업장 단위로 자료 제출 받음"
              color="#10b981"
              checked={!!form.hasSubmission} onChange={v => update("hasSubmission", v)} />
          </div>
        </div>

        <div className="field">
          <label className="field-label">첨부파일</label>
          <FileAttacher files={form.files} onFilesChange={v => update("files", v)} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 24, borderTop: "1px solid var(--line-2)", paddingTop: 20 }}>
          {submitError && <span style={{color: "var(--danger)", fontSize: 13, alignSelf: "center"}}>{submitError}</span>}
          <button className="btn btn-secondary" onClick={onCancel}>취소</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> {isEdit ? "수정하기" : "게시하기"}</>}
          </button>
        </div>
      </div>
    </div>
  );
};

// 시각적 토글 칩 — 켜짐/꺼짐을 명확히 구분
const Check = ({ label, desc, icon, color = "#3b82f6", checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    style={{
      display: "inline-flex", alignItems: "center", gap: 10,
      padding: "10px 14px",
      border: checked ? `1.5px solid ${color}` : "1.5px solid var(--line)",
      borderRadius: 10,
      background: checked
        ? `color-mix(in oklab, ${color} 10%, var(--bg-elev))`
        : "var(--bg-elev)",
      cursor: "pointer",
      transition: "all .15s ease",
      textAlign: "left",
      minWidth: 180,
      boxShadow: checked ? `0 0 0 3px color-mix(in oklab, ${color} 14%, transparent)` : "none",
    }}
  >
    {/* 토글 스위치 인디케이터 */}
    <span style={{
      position: "relative",
      width: 32, height: 18, borderRadius: 999,
      background: checked ? color : "var(--line)",
      transition: "background .2s",
      flexShrink: 0,
    }}>
      <span style={{
        position: "absolute",
        top: 2, left: checked ? 16 : 2,
        width: 14, height: 14, borderRadius: "50%",
        background: "#fff",
        boxShadow: "0 1px 3px rgba(0,0,0,.2)",
        transition: "left .2s",
      }} />
    </span>
    {/* 아이콘 */}
    {icon && (
      <span style={{
        display: "grid", placeItems: "center",
        width: 28, height: 28, borderRadius: 7,
        background: checked ? `color-mix(in oklab, ${color} 18%, transparent)` : "var(--bg-sunk)",
        color: checked ? color : "var(--fg-4)",
        transition: "all .15s",
        flexShrink: 0,
      }}>
        <Icon name={icon} size={14} />
      </span>
    )}
    {/* 라벨 + 설명 */}
    <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
      <span style={{ fontWeight: 700, fontSize: 13, color: checked ? color : "var(--fg-2)" }}>
        {label}
      </span>
      {desc && (
        <span style={{ fontSize: 11, color: "var(--fg-3)", lineHeight: 1.3 }}>{desc}</span>
      )}
    </span>
  </button>
);

// ─── PDF 첫 페이지 자동 썸네일 (pdf.js 지연 로드) ───────────────
// 교육자료 등 이미지가 아닌 PDF도 포스터처럼 미리보기 이미지로 표시
let _wvPdfjsPromise = null;
const loadPdfJs = () => {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (_wvPdfjsPromise) return _wvPdfjsPromise;
  _wvPdfjsPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js";
    s.onload = () => {
      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
      } catch (e) {}
      resolve(window.pdfjsLib);
    };
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return _wvPdfjsPromise;
};

// PDF 파일(File) → 첫 장 이미지(JPG File). 업로드 시 썸네일 자동 생성용.
const pdfFileToThumb = async (file) => {
  try {
    if (!file || !/\.pdf$/i.test(file.name || "")) return null;
    const lib = await loadPdfJs();
    const buf = await file.arrayBuffer();
    const pdf = await lib.getDocument({ data: buf }).promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = 560 / base.width;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], "thumb.jpg", { type: "image/jpeg" }) : null;
  } catch (_) { return null; }
};

// 영상 파일(mp4 등) 여부 — 파일명 기준(저장 URL은 /api/file 이라 확장자 없음)
const isVideoName = (n) => /\.(mp4|webm|mov|m4v|ogg|ogv)$/i.test(String(n || ""));

// 영상 파일(File) → 한 프레임 캡처 이미지(JPG File). 업로드 시 썸네일 자동 생성용.
const videoFileToThumb = (file) => new Promise((resolve) => {
  try {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true; v.playsInline = true; v.src = url;
    const done = (res) => { try { URL.revokeObjectURL(url); } catch (_) {} resolve(res); };
    let seeked = false;
    v.onloadedmetadata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (_) { done(null); } };
    v.onseeked = () => {
      if (seeked) return; seeked = true;
      try {
        const scale = 560 / (v.videoWidth || 560);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round((v.videoWidth || 560) * scale);
        canvas.height = Math.round((v.videoHeight || 315) * scale);
        canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(b => done(b ? new File([b], "thumb.jpg", { type: "image/jpeg" }) : null), "image/jpeg", 0.82);
      } catch (_) { done(null); }
    };
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000); // 안전장치
  } catch (_) { resolve(null); }
});

const PdfThumb = ({ url }) => {
  const [dataUrl, setDataUrl] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    loadPdfJs()
      .then(async (pdfjs) => {
        const pdf = await pdfjs.getDocument(url).promise;
        const page = await pdf.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const scale = 400 / base.width;
        const vp = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = vp.width;
        canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
        if (!cancelled) setDataUrl(canvas.toDataURL("image/jpeg", 0.82));
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [url]);
  if (failed)
    return (
      <div style={{ textAlign: "center", color: "var(--fg-3)" }}>
        <Icon name="file" size={36} />
        <div style={{ fontSize: 11, marginTop: 4 }}>미리보기 없음</div>
      </div>
    );
  if (!dataUrl)
    return (
      <div style={{ textAlign: "center", color: "var(--fg-3)" }}>
        <Icon name="file" size={36} />
        <div style={{ fontSize: 11, marginTop: 4 }}>미리보기 생성 중…</div>
      </div>
    );
  return <img src={dataUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
};

// ═══════════════════════════════════════════════════════════════
// 자료실 (library 타입 카테고리: 안전보건표지 / 안전보건 포스터)
//   - 썸네일 카드 그리드 + 하위분류 탭 + 검색
//   - 관리자/안전관리자만 업로드·삭제, 직원은 다운로드만
// ═══════════════════════════════════════════════════════════════
// 교육자료 등 자료실 부서 구분(본부 기준) — 소유자 지정
const EDU_DEPTS = window.WV_EDU_DEPTS;

// 유튜브 URL에서 영상 ID 추출(watch/youtu.be/embed/shorts 등 지원)
const ytId = (url) => {
  const s = String(url || "");
  let m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/|live\/))([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
};
const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const ytEmbed = (id) => `https://www.youtube-nocookie.com/embed/${id}`;

// 교육자료를 교육종류끼리 묶고 정해 둔 순서로 세운다. 순서를 안 정한 종류는 뒤에 가나다순('기타'는 맨 끝), 새 자료는 묶음 맨 앞
const LIB_NO_SUB = "기타";
const libSubOf = (it) => it.subCategory || LIB_NO_SUB;
const libSubSort = (order) => {
  const subs = (order && order.subs) || [];
  // '기타'를 맨 끝에 둔 채 저장했으면, 나중에 생긴 종류보다도 뒤에 둔다
  const rank = (s) => { const i = subs.indexOf(s); return s === LIB_NO_SUB && (i < 0 || i === subs.length - 1) ? 1e9 : i < 0 ? 1e8 : i; };
  return (a, b) => rank(a) - rank(b) || a.localeCompare(b, "ko");
};
const libGroups = (items, order) => {
  const pos = new Map(((order && order.ids) || []).map((id, i) => [String(id), i]));
  const at = (it) => (pos.has(String(it.id)) ? pos.get(String(it.id)) : -1);
  return [...new Set(items.map(libSubOf))].sort(libSubSort(order))
    .map(sub => ({ sub, list: items.filter(it => libSubOf(it) === sub).sort((a, b) => at(a) - at(b)) }));
};

const LibraryOrderModal = ({ groups: initial, onClose, onSave }) => {
  const [groups, setGroups] = React.useState(initial);
  const [open, setOpen] = React.useState(null);      // 자료를 펼쳐 놓은 교육종류
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const move = (arr, from, to) => { const n = [...arr]; n.splice(to, 0, n.splice(from, 1)[0]); return n; };
  const close = () => { if (groups === initial || window.confirm("바꾼 순서를 저장하지 않고 닫을까요?")) onClose(); };
  const save = async () => {
    setSaving(true); setError("");
    try { await onSave({ subs: groups.map(g => g.sub), ids: groups.flatMap(g => g.list.map(it => it.id)) }); }
    catch (e) { setError("저장 실패: " + (e.message || e)); setSaving(false); }
  };
  const bs = { minWidth: 32, height: 32, border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg)", cursor: "pointer", fontSize: 13, color: "var(--fg-2)", padding: "0 8px", flexShrink: 0, whiteSpace: "nowrap" };
  const btns = (name, i, len, go) => (<>
    {[["맨 앞", "맨 앞으로", 0, i === 0], ["▲", "위로", i - 1, i === 0], ["▼", "아래로", i + 1, i === len - 1]].map(([t, tip, to, off]) => (
      <button key={t} type="button" style={{ ...bs, opacity: off ? 0.35 : 1 }} disabled={saving || off} title={tip} aria-label={name + " " + tip} onClick={() => go(to)}>{t}</button>
    ))}
  </>);
  return (
    <div className="modal-overlay">
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>게시 순서 바꾸기</h2>
          <button className="btn btn-ghost btn-sm" onClick={close} disabled={saving} aria-label="닫기"><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: "var(--fg-3)", marginBottom: 12, lineHeight: 1.6 }}>
            교육종류 이름을 누르면 그 안의 자료가 펼쳐집니다. 저장하면 모든 직원에게 이 순서로 보입니다.
          </div>
          {groups.map((g, gi) => (
            <div key={g.sub} style={{ border: "1px solid var(--line)", borderRadius: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 10px", background: "var(--bg-sunk)", borderRadius: 8 }}>
                <button type="button" aria-expanded={open === g.sub} onClick={() => setOpen(open === g.sub ? null : g.sub)}
                  style={{ flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "none", cursor: "pointer", fontSize: 14, fontWeight: 700, color: "var(--fg)", padding: "4px 0", overflowWrap: "anywhere" }}>
                  <span style={{ display: "inline-block", marginRight: 6, transform: open === g.sub ? "rotate(90deg)" : "none" }}><Icon name="chevron-right" size={12} /></span>
                  {g.sub} <span style={{ fontWeight: 500, fontSize: 13, color: "var(--fg-3)" }}>{g.list.length}건</span>
                </button>
                {btns(g.sub, gi, groups.length, to => setGroups(move(groups, gi, to)))}
              </div>
              {open === g.sub && g.list.map((it, i) => (
                <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 10px", borderTop: "1px solid var(--line)" }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflowWrap: "anywhere" }}>{i + 1}. {it.title}</span>
                  {btns(it.title, i, g.list.length, to => setGroups(groups.map(x => (x === g ? { ...g, list: move(g.list, i, to) } : x))))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {error && <div role="alert" style={{ color: "var(--danger)", fontSize: 13, padding: "10px 24px", background: "color-mix(in oklab, var(--danger) 10%, transparent)" }}>{error}</div>}
        <div className="modal-ft">
          <button className="btn btn-secondary" onClick={close} disabled={saving}>취소</button>
          <button className="btn btn-primary" onClick={save} disabled={saving || groups === initial}>
            {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 저장</>}
          </button>
        </div>
      </div>
    </div>
  );
};

const LibraryView = ({ cat, onNav, role, currentUser, initDept, initSub }) => {
  const D = window.WV_DATA;
  const can = D.can[role] || D.can["staff"];
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [subFilter, setSubFilter] = React.useState(initSub || "전체");
  const [deptFilter, setDeptFilter] = React.useState((!window.WV_noDept(cat) && initDept) || "전체");   // 부서 묶기(메뉴에서 부서·교육종류를 눌러 들어오면 그 분류로 시작)
  const [showUpload, setShowUpload] = React.useState(false);
  const [editItem, setEditItem] = React.useState(null);
  const [detailItem, setDetailItem] = React.useState(null);     // 카드 클릭 → 본문 보기
  // shortcut: 카테고리 이름에 '교육'이 있어야 묶는다. 다른 자료실도 묶으려면 카테고리 설정으로 바꿀 것
  const isEdu = String(cat.name || "").includes("교육");
  const [orders, setOrders] = React.useState({});               // 게시 순서 설정(카테고리별)
  const [showOrder, setShowOrder] = React.useState(false);
  const order = orders[cat.id];
  const subOf = (it) => (isEdu ? libSubOf(it) : it.subCategory);   // 교육자료는 종류를 비운 것도 '기타'로 골라 볼 수 있게
  const openOrder = async () => {
    const o = window.WV_API.getLibraryOrder ? await window.WV_API.getLibraryOrder() : null;            // 못 읽은 채 저장하면 정해 둔 순서를 덮으므로 다시 읽고 연다
    if (!o) { alert("게시 순서를 불러오지 못했습니다. 화면을 새로 고친 뒤 다시 눌러 주세요."); return; }
    setOrders(o); setShowOrder(true);
  };
  const saveOrder = async (v) => {
    const next = { ...orders, [cat.id]: v };
    await window.WV_API.saveLibraryOrder(next);
    setOrders(next); setShowOrder(false);
  };

  // 부서(departments) CSV → 배열 (등록 화면 순서 EDU_DEPTS 기준으로 정렬)
  const sortDepts = (arr) => [...arr].sort((a, b) => {
    const ia = EDU_DEPTS.indexOf(a), ib = EDU_DEPTS.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b, "ko");
  });
  const deptsOf = (it) => window.WV_noDept(cat) ? [] : sortDepts(String(it.departments || "").split(",").map(s => s.trim()).filter(Boolean));

  const reload = React.useCallback(() => {
    setLoading(true);
    // 배포 전에 열어 둔 창에는 getLibraryOrder 가 없을 수 있다(없으면 기본 순서로)
    // 이 자료실 카테고리 것만 스코프로 로드(썸네일 포함) — 다른 카테고리 base64 썸네일까지 받던 문제 해결
    Promise.all([window.WV_API.getPosts(cat.id), isEdu && window.WV_API.getLibraryOrder ? window.WV_API.getLibraryOrder() : null]).then(([data, o]) => {
      if (o) setOrders(o);
      setItems(data.filter(p => p.categoryId === cat.id && p.status !== "deleted"));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [cat.id, isEdu]);
  React.useEffect(() => { reload(); }, [reload]);

  // 부서 목록 (등록된 자료의 departments에서 추출) — '부서 지정 안함'도 뒤에
  const deptList = React.useMemo(() => {
    const set = new Set();
    items.forEach(it => deptsOf(it).forEach(d => set.add(d)));
    const arr = sortDepts([...set]);
    const hasNone = items.some(it => deptsOf(it).length === 0);
    return ["전체", ...arr, ...(hasNone ? ["부서 미지정"] : [])];
  }, [items]);

  // 현재 선택된 부서에 속한 자료만(교육종류 칩 계산용)
  const inDept = (it) => deptFilter === "전체"
    || (deptFilter === "부서 미지정" ? deptsOf(it).length === 0 : deptsOf(it).includes(deptFilter));

  // 교육종류(subCategory) 목록 — 선택 부서 범위 안에서 추출
  const subCats = React.useMemo(() => {
    const set = new Set();
    items.filter(inDept).forEach(it => { if (subOf(it)) set.add(subOf(it)); });
    return ["전체", ...[...set].sort(isEdu ? libSubSort(order) : (a, b) => a.localeCompare(b, "ko"))];
  }, [items, deptFilter, order]);

  const filtered = items.filter(it => {
    const matchDept = inDept(it);
    const matchSub = subFilter === "전체" || subOf(it) === subFilter;
    const matchSearch = !search ||
      it.title?.toLowerCase().includes(search.toLowerCase()) ||
      it.content?.toLowerCase().includes(search.toLowerCase());
    return matchDept && matchSub && matchSearch;
  });

  // attachments(JSON 문자열)에서 첫 파일 URL 뽑기
  // 사고 사례 전파: 당사 사례와 외부 중대재해(서비스업) 사례를 두 칸으로 나눠 보여줌
  const isAcc = cat.id === "accident-cases";
  const accScope = (it) => it.caseScope || (it.sourceAccidentId ? "own" : "external");
  const listGroups = isAcc
    ? [
        { key: "own", label: "당사 사례", desc: "우리 회사에서 발생한 사고 사례", color: "#1e5fcf", list: filtered.filter(it => accScope(it) === "own") },
        { key: "external", label: "중대재해(서비스업) 사례", desc: "중대재해 사이렌", color: "#c2410c", list: filtered.filter(it => accScope(it) !== "own") },
      ]
    : isEdu
    ? libGroups(filtered, order).map(g => ({ key: g.sub, label: g.sub, color: "var(--primary)", list: g.list }))
    : [{ key: "all", label: "", list: filtered }];

  const firstFileName = (it) => {
    try {
      const arr = typeof it.attachments === "string" ? JSON.parse(it.attachments) : it.attachments;
      return Array.isArray(arr) && arr[0] ? (arr[0].name || "") : "";
    } catch (_) { return ""; }
  };
  const firstFileUrl = (it) => {
    try {
      const arr = typeof it.attachments === "string" ? JSON.parse(it.attachments) : it.attachments;
      return Array.isArray(arr) && arr[0] ? arr[0].url : null;
    } catch { return null; }
  };
  // 첨부 중 영상 파일(mp4 등) URL (파일명 기준 판별)
  const firstVideoUrl = (it) => {
    try {
      const arr = typeof it.attachments === "string" ? JSON.parse(it.attachments) : it.attachments;
      const f = Array.isArray(arr) ? arr.find(x => isVideoName(x && (x.name || x.url))) : null;
      return f ? f.url : null;
    } catch { return null; }
  };
  const fileCount = (it) => {
    try {
      const arr = typeof it.attachments === "string" ? JSON.parse(it.attachments) : it.attachments;
      return Array.isArray(arr) ? arr.length : 0;
    } catch { return 0; }
  };

  const handleDelete = async (it) => {
    if (!window.confirm(`"${it.title}" 자료를 삭제하시겠습니까? 지우면 되돌릴 수 없습니다.`)) return;
    try {
      await window.WV_API.deletePost(it.id);
      reload();
    } catch (e) { alert("삭제 실패: " + (e.message || e)); }
  };

  return (
    <div className="content">
      <div className="bcr" onClick={() => onNav({ name: "dashboard" })}>
        <Icon name="arrow-left" size={14} /> 대시보드
      </div>

      <div className="content-hd">
        <div>
          <h1 className="content-title">{cat.name}</h1>
          <div className="content-sub">{cat.desc}</div>
          <div style={{ marginTop: 8 }}><span className="meta">총 {items.length}건</span></div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isEdu && role === "admin" && items.length > 1 && (
            <button className="btn btn-secondary" onClick={openOrder}>게시 순서 바꾸기</button>
          )}
          {can.upload && (
            <button className="btn btn-primary" onClick={() => { setEditItem(null); setShowUpload(true); }}>
              <Icon name="upload" size={14} /> 자료 등록
            </button>
          )}
        </div>
      </div>

      {/* 부서 묶기 (자료의 부서 태그가 있을 때만 표시 · 사고 사례 전파는 부서와 무관해서 숨김) */}
      {!isAcc && !window.WV_noDept(cat) && deptList.length > 1 && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)", marginBottom: 5 }}>부서</div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {deptList.map(d => {
              const n = d === "전체" ? items.length : items.filter(i => (d === "부서 미지정" ? deptsOf(i).length === 0 : deptsOf(i).includes(d))).length;
              return (
                <button key={d} onClick={() => { setDeptFilter(d); setSubFilter("전체"); }}
                  style={{
                    padding: "6px 13px", borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: "pointer",
                    border: "1px solid " + (deptFilter === d ? "var(--primary)" : "var(--line)"),
                    background: deptFilter === d ? "var(--primary)" : "var(--bg)",
                    color: deptFilter === d ? "#fff" : "var(--fg-2)",
                  }}>
                  {d} <span style={{ opacity: 0.7 }}>{n}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 교육종류 탭 + 검색 */}
      <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", flex: 1 }}>
          {subCats.map(sc => (
            <button key={sc} onClick={() => setSubFilter(sc)}
              style={{
                padding: "6px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: "pointer",
                border: "1px solid " + (subFilter === sc ? "var(--primary)" : "var(--line)"),
                background: subFilter === sc ? "var(--primary)" : "var(--bg)",
                color: subFilter === sc ? "#fff" : "var(--fg-2)",
              }}>
              {sc} {sc !== "전체" && <span style={{ opacity: 0.7 }}>{items.filter(i => inDept(i) && subOf(i) === sc).length}</span>}
            </button>
          ))}
        </div>
        <input className="field-input" style={{ width: 220 }} placeholder="제목·내용 검색"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "var(--fg-3)" }}>
          <span className="login-spinner" style={{ width: 32, height: 32 }} /> 불러오는 중...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--fg-3)" }}>
          <Icon name="image" size={32} />
          <div style={{ marginTop: 12 }}>
            {items.length === 0 ? "등록된 자료가 없습니다." : "검색 결과가 없습니다."}
          </div>
          {can.upload && items.length === 0 && (
            <button className="btn btn-primary" style={{ marginTop: 16 }}
              onClick={() => { setEditItem(null); setShowUpload(true); }}>첫 자료 등록하기</button>
          )}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>{listGroups.map(g => (
        <div key={g.key} style={g.label ? { border: "1px solid var(--line)", borderTop: "4px solid " + g.color, borderRadius: 12, padding: "14px 16px 16px", background: "var(--bg-elev)" } : null}>
          {g.label && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: g.color }}>{g.label}</h2>
              <span style={{ fontSize: 12.5, color: "var(--fg-3)" }}>{g.desc ? g.desc + " · " : ""}{g.list.length}건</span>
            </div>
          )}
          {g.label && g.list.length === 0 ? (
            <div style={{ padding: "22px 0", textAlign: "center", color: "var(--fg-3)", fontSize: 13 }}>아직 올라온 사례가 없습니다.</div>
          ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
          {g.list.map(it => {
            const fileUrl = firstFileUrl(it);
            const vid = ytId(it.videoUrl);
            const vFileUrl = firstVideoUrl(it);        // 첨부 영상(mp4 등)
            const isVideo = !!vid || !!vFileUrl;       // 영상 자료 여부(유튜브 또는 파일)
            // 유튜브 썸네일 최우선 → 자동 생성 썸네일(PDF·영상 캡처) → 이미지 첨부
            const thumb = (vid ? ytThumb(vid) : null) || it.thumbUrl || (fileUrl && /\.(png|jpe?g|gif|webp)$/i.test(fileUrl) ? fileUrl : null);
            return (
              <div key={it.id} className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                {/* 썸네일 (클릭 시 본문 보기) */}
                <div onClick={() => setDetailItem(it)} title="클릭하여 내용 보기" style={{
                  aspectRatio: "4/3", background: "var(--bg-sunk)", display: "flex", cursor: "pointer",
                  alignItems: "center", justifyContent: "center", overflow: "hidden", position: "relative",
                }}>
                  {thumb
                    ? <img src={thumb} alt={it.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : (fileUrl && /\.pdf(\?|$)/i.test(fileUrl))
                      ? <PdfThumb url={fileUrl} />
                      : <div style={{ textAlign: "center", color: "var(--fg-3)" }}>
                          <Icon name="file" size={36} />
                          <div style={{ fontSize: 11, marginTop: 4 }}>미리보기 없음</div>
                        </div>}
                  {isVideo && (
                    <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                      <span style={{ width: 52, height: 52, borderRadius: "50%", background: "rgba(0,0,0,0.6)", color: "#fff",
                        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, boxShadow: "0 2px 8px rgba(0,0,0,.4)" }}>▶</span>
                    </span>
                  )}
                  {it.subCategory && (
                    <span style={{
                      position: "absolute", top: 8, left: 8, padding: "2px 8px", borderRadius: 10,
                      fontSize: 10, fontWeight: 700, background: "rgba(0,0,0,0.6)", color: "#fff",
                    }}>{it.subCategory}</span>
                  )}
                </div>
                {/* 정보 */}
                <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                  <div onClick={() => setDetailItem(it)} style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.3, cursor: "pointer" }}>{it.title}</div>
                  {/* 부서 태그(여러 부서면 모두 표시) */}
                  {deptsOf(it).length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {deptsOf(it).map(d => (
                        <span key={d} style={{ fontSize: 10, fontWeight: 700, color: "var(--primary)", background: "var(--primary-soft,#eef3ff)", borderRadius: 10, padding: "1px 7px" }}>{d}</span>
                      ))}
                    </div>
                  )}
                  {/* 본문은 카드에 표시 안 함. 클릭하면 내용 보기 */}
                  <div className="meta" style={{ fontSize: 11, marginTop: "auto" }}>
                    {isVideo ? "영상 · " : ""}{it.subCategory ? it.subCategory + " · " : ""}{KOSHORTDATE(it.createdAt)}{fileCount(it) ? " · 파일 " + fileCount(it) + "개" : ""}
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                    {isVideo ? (
                      <button className="btn btn-primary btn-sm" style={{ flex: 1, justifyContent: "center" }} onClick={() => setDetailItem(it)}>
                        ▶ 영상 보기
                      </button>
                    ) : fileUrl ? (
                      <a href={window.WV_fileDl ? window.WV_fileDl(fileUrl, firstFileName(it)) : fileUrl} download className="btn btn-primary btn-sm" style={{ flex: 1, justifyContent: "center", textDecoration: "none" }}>
                        <Icon name="download" size={12} /> 다운로드
                      </a>
                    ) : (
                      <span className="btn btn-secondary btn-sm" style={{ flex: 1, justifyContent: "center", opacity: 0.5 }}>파일 없음</span>
                    )}
                    {WV_canEditPost(it) && (
                      <>
                        <button className="btn btn-secondary btn-sm" onClick={() => { setEditItem(it); setShowUpload(true); }} title="수정">
                          <Icon name="edit" size={12} />
                        </button>
                        {role === "admin" && <button className="btn btn-danger btn-sm" onClick={() => handleDelete(it)} title="삭제">
                          <Icon name="trash" size={12} />
                        </button>}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
          )}
        </div>
      ))}</div>
      )}

      {showOrder && <LibraryOrderModal groups={libGroups(items, order)} onClose={() => setShowOrder(false)} onSave={saveOrder} />}

      {showUpload && (
        <LibraryUploadModal
          cat={cat} currentUser={currentUser} editItem={editItem}
          existingSubCats={subCats.filter(s => s !== "전체")}
          onClose={() => { setShowUpload(false); setEditItem(null); }}
          onSaved={() => { setShowUpload(false); setEditItem(null); reload(); }}
        />
      )}

      {/* 자료 상세(본문) 보기 */}
      {detailItem && (() => {
        let files = [];
        try { const a = typeof detailItem.attachments === "string" ? JSON.parse(detailItem.attachments) : detailItem.attachments; files = Array.isArray(a) ? a : []; } catch (_) {}
        const dps = deptsOf(detailItem);
        const vFile = files.find(f => isVideoName(f && (f.name || f.url)));
        return (
          <div className="modal-overlay" onClick={() => setDetailItem(null)}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
              <div className="modal-hd">
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{detailItem.title}</h2>
                <button className="btn btn-ghost btn-sm" onClick={() => setDetailItem(null)}><Icon name="x" size={14} /></button>
              </div>
              <div className="modal-bd">
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                  {detailItem.subCategory && <span className="chip chip-primary">{detailItem.subCategory}</span>}
                  {dps.map(d => <span key={d} style={{ fontSize: 11, fontWeight: 700, color: "var(--primary)", background: "var(--primary-soft,#eef3ff)", borderRadius: 10, padding: "2px 9px" }}>{d}</span>)}
                </div>
                {ytId(detailItem.videoUrl) ? (
                  <div style={{ position: "relative", width: "100%", aspectRatio: "16/9", marginBottom: 14, borderRadius: 8, overflow: "hidden", background: "#000" }}>
                    <iframe src={ytEmbed(ytId(detailItem.videoUrl))} title={detailItem.title} allowFullScreen
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
                  </div>
                ) : vFile ? (
                  <video src={vFile.url} controls poster={detailItem.thumbUrl || ""}
                    style={{ width: "100%", maxHeight: 360, borderRadius: 8, marginBottom: 14, background: "#000" }} />
                ) : null}
                {detailItem.content
                  ? <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: "pre-wrap", color: "var(--fg)" }}>{detailItem.content}</div>
                  : <div className="meta" style={{ fontSize: 13 }}>등록된 설명(본문)이 없습니다.</div>}
                {files.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-2)", marginBottom: 8 }}>첨부 자료 ({files.length})</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {files.map((f, i) => (
                        <a key={i} href={window.WV_fileDl ? window.WV_fileDl(f.url, f.name) : f.url} download className="btn btn-secondary btn-sm" style={{ justifyContent: "flex-start", textDecoration: "none" }}>
                          <Icon name="download" size={13} /> {f.name || f.url}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-ft">
                <button className="btn btn-secondary" onClick={() => setDetailItem(null)}>닫기</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

// 이미지 파일을 미리보기용으로 축소 (긴 변 maxW px, JPEG 압축) → 작은 File 반환. 실패/부적합 시 원본 그대로.
async function resizeImageFile(file, maxW = 800, quality = 0.82) {
  try {
    if (!file || !/\.(png|jpe?g|webp)$/i.test(file.name || "")) return file; // gif(애니메이션) 등은 원본 유지
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl;
    });
    const longSide = Math.max(img.width, img.height);
    const scale = Math.min(1, maxW / longSide);
    if (scale >= 1 && file.size < 300 * 1024) return file; // 이미 충분히 작으면 그대로
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file; // 오히려 커지면 원본 사용
    const base = (file.name || "thumb").replace(/\.[^.]+$/, "");
    return new File([blob], base + ".jpg", { type: "image/jpeg" });
  } catch (e) { return file; }
}

// 자료실 업로드/수정 모달
const LibraryUploadModal = ({ cat, currentUser, editItem, existingSubCats, onClose, onSaved }) => {
  const [title, setTitle] = React.useState(editItem?.title || "");
  const [desc, setDesc] = React.useState(editItem?.content || "");
  const [subCategory, setSubCategory] = React.useState(editItem?.subCategory || "");
  const isAccCat = cat.id === "accident-cases";
  const [caseScope, setCaseScope] = React.useState(editItem?.caseScope || (editItem?.sourceAccidentId ? "own" : "external"));
  const [videoUrl, setVideoUrl] = React.useState(editItem?.videoUrl || "");
  const [departments, setDepartments] = React.useState(
    String(editItem?.departments || "").split(",").map(s => s.trim()).filter(Boolean)
  );
  const allDepts = EDU_DEPTS;
  const toggleDept = (d) => setDepartments(xs => xs.includes(d) ? xs.filter(x => x !== d) : [...xs, d]);
  const [thumbUrl, setThumbUrl] = React.useState(editItem?.thumbUrl || "");
  const [files, setFiles] = React.useState(() => {
    try {
      const arr = typeof editItem?.attachments === "string" ? JSON.parse(editItem.attachments) : editItem?.attachments;
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [thumbUploading, setThumbUploading] = React.useState(false);
  const thumbRef = React.useRef(null);

  const uploadThumb = async (file) => {
    if (!file) return;
    if (!/\.(png|jpe?g|gif|webp)$/i.test(file.name)) { setError("썸네일은 이미지 파일만 가능합니다."); return; }
    setThumbUploading(true); setError("");
    try {
      const small = await resizeImageFile(file, 800, 0.82);   // 미리보기용 자동 축소
      const fd = new FormData(); fd.append("file", small);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error("업로드 실패");
      setThumbUrl(d.url);
    } catch (e) { setError("썸네일 업로드 실패"); }
    setThumbUploading(false);
  };

  const handleSave = async () => {
    if (!title.trim()) { setError("제목을 입력해주세요."); return; }
    setSaving(true); setError("");
    try {
      const payload = {
        title: title.trim(), content: desc.trim(), categoryId: cat.id,
        authorId: String(currentUser?.id || ""), authorName: (window.WV_ACTOR?.get(currentUser)) || currentUser?.name || "",
        attachments: JSON.stringify(files), thumbUrl, subCategory: subCategory.trim(),
        departments: departments.join(","), videoUrl: videoUrl.trim(),
        ...(isAccCat ? { caseScope } : {}),
      };
      if (editItem) await window.WV_API.updatePost(editItem.id, payload);
      else { const r = await window.WV_API.addPost(payload); if (!r || !r.post) throw new Error((r && r.error) || "서버가 거절했습니다."); }
      onSaved();
    } catch (e) { setError("저장 실패: " + (e.message || e)); setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{editItem ? "자료 수정" : "자료 등록"} · {cat.name}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}

          <div className="field">
            <label className="field-label">제목 *</label>
            <input className="field-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 지게차 운행 안전수칙" />
          </div>
          {isAccCat && (
            <div className="field">
              <label className="field-label">구분 *</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[["own", "당사 사례"], ["external", "중대재해(서비스업) 사례"]].map(([v, t]) => (
                  <button key={v} type="button" onClick={() => setCaseScope(v)}
                    style={{ padding: "7px 14px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer",
                      border: "1px solid " + (caseScope === v ? "var(--primary)" : "var(--line)"),
                      background: caseScope === v ? "var(--primary)" : "var(--bg)", color: caseScope === v ? "#fff" : "var(--fg-2)" }}>{t}</button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label className="field-label">{isAccCat ? "재해 유형" : "교육종류"} <span style={{ fontSize: 11, color: "var(--fg-3)" }}>(탭으로 묶임 · 비워도 됨)</span></label>
            <input className="field-input" value={subCategory} onChange={e => setSubCategory(e.target.value)}
              placeholder={isAccCat ? "예: 떨어짐 / 끼임 / 넘어짐 / 부딪힘" : "예: 채용시 / 정기 / 특별 / MSDS"} list="lib-subcats" />
            <datalist id="lib-subcats">
              {[...(isAccCat ? ["떨어짐", "넘어짐", "끼임", "부딪힘", "깔림·뒤집힘", "맞음", "질식", "감전", "화재·폭발", "기타"] : ["채용시", "정기", "특별", "작업내용 변경시", "관리감독자", "MSDS", "기타"]), ...existingSubCats].filter((v, i, a) => v && a.indexOf(v) === i).map(s => <option key={s} value={s} />)}
            </datalist>
          </div>

          {!isAccCat && !window.WV_noDept(cat) && allDepts.length > 0 && (
            <div className="field">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <label className="field-label" style={{ marginBottom: 0 }}>부서 <span style={{ fontSize: 11, color: "var(--fg-3)" }}>(여러 부서 선택 가능 · 선택한 부서마다 자료가 표시됨)</span></label>
                <button type="button"
                  onClick={() => setDepartments(allDepts.every(d => departments.includes(d)) ? [] : [...allDepts])}
                  style={{ fontSize: 12, fontWeight: 700, color: "var(--primary)", background: "none", border: "none", cursor: "pointer", whiteSpace: "nowrap" }}>
                  {allDepts.every(d => departments.includes(d)) ? "전체 해제" : "전체 선택"}
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {allDepts.map(d => {
                  const on = departments.includes(d);
                  return (
                    <button type="button" key={d} onClick={() => toggleDept(d)}
                      style={{ padding: "5px 11px", borderRadius: 16, fontSize: 12.5, fontWeight: 600, cursor: "pointer",
                        border: "1px solid " + (on ? "var(--primary)" : "var(--line)"),
                        background: on ? "var(--primary)" : "var(--bg)", color: on ? "#fff" : "var(--fg-2)" }}>
                      {on ? "✓ " : ""}{d}
                    </button>
                  );
                })}
              </div>
              {departments.filter(d => !allDepts.includes(d)).length > 0 && (
                <div style={{ marginTop: 6, fontSize: 11, color: "var(--fg-3)" }}>그 외: {departments.filter(d => !allDepts.includes(d)).join(", ")}</div>
              )}
            </div>
          )}

          <div className="field">
            <label className="field-label">설명 (선택)</label>
            <textarea className="field-textarea" value={desc} onChange={e => setDesc(e.target.value)}
              placeholder="자료에 대한 간단한 설명" style={{ minHeight: 60 }} />
          </div>

          <div className="field">
            <label className="field-label">유튜브 영상 링크 <span style={{ fontSize: 11, color: "var(--fg-3)" }}>(선택 · 안전보건공단 등 유튜브 주소 붙여넣기)</span></label>
            <input className="field-input" value={videoUrl} onChange={e => setVideoUrl(e.target.value)}
              placeholder="예: https://www.youtube.com/watch?v=..." />
            {videoUrl.trim() && !ytId(videoUrl) && (
              <div style={{ fontSize: 11, color: "#b45309", marginTop: 4 }}>유튜브 주소 형식이 아닌 것 같아요. (youtube.com/watch?v=... 또는 youtu.be/...)</div>
            )}
            {ytId(videoUrl) && (
              <div style={{ fontSize: 11, color: "var(--success,#1f8a5b)", marginTop: 4 }}>✓ 영상 인식됨. 자료실에서 바로 재생됩니다.</div>
            )}
          </div>

          {/* 카드 미리보기 — 실제 카드와 동일 우선순위(영상 > 첨부 자동썸네일) */}
          {(() => {
            const vid = ytId(videoUrl);
            const previewThumb = (vid ? ytThumb(vid) : "") || thumbUrl;
            if (!thumbUploading && !previewThumb) return null;
            return (
              <div className="field">
                <label className="field-label">카드 미리보기 <span style={{ fontSize: 11, color: "var(--fg-3)" }}>(자동 생성)</span></label>
                {thumbUploading && !vid ? (
                  <div style={{ fontSize: 13, color: "var(--fg-3)" }}><span className="login-spinner" /> 미리보기 만드는 중...</div>
                ) : (
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <img src={previewThumb} alt="미리보기" style={{ width: 80, height: 60, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }} />
                    <span style={{ fontSize: 12, color: "var(--fg-3)" }}>{vid ? "영상 썸네일이 카드에 표시됩니다" : "첨부 자료에서 자동으로 만들어졌어요"}</span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 첨부파일 (다운로드용) */}
          <div className="field">
            <label className="field-label">첨부 파일 (다운로드용) <span style={{ fontSize: 11, color: "var(--fg-3)" }}>(문서 자료면 올리기 · 영상만이면 비워도 됨)</span></label>
            <FileAttacher files={files} onFilesChange={setFiles}
              onRawFiles={async (rawFiles) => {
                // 미리보기를 직접 안 올렸으면, 첨부한 PDF 첫 장 또는 영상 한 장면으로 썸네일 자동 생성
                if (thumbUrl) return;
                const list = rawFiles || [];
                const pdf = list.find(f => /\.pdf$/i.test(f.name || ""));
                const vfile = list.find(f => isVideoName(f.name || ""));
                if (!pdf && !vfile) return;
                setThumbUploading(true);
                try {
                  const t = pdf ? await pdfFileToThumb(pdf) : await videoFileToThumb(vfile);
                  if (t) { const r = await window.WV_API.uploadFile(t); if (r && r.url) setThumbUrl(r.url); }
                } catch (_) {}
                setThumbUploading(false);
              }} />
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn btn-secondary" onClick={onClose}>취소</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> {editItem ? "수정" : "등록"}</>}
          </button>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { CategoryView, PostDetail, Compose, PostRow, PostCard, SubmitModal, CommentRow, Check, FileAttacher, LibraryView, LibraryUploadModal });
