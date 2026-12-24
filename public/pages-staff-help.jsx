// 윌앤비전 - 직원 문의 해결 (시스템 관리자 전용 안내 화면)
//   직원이 자주 묻는 것을 '원인 → 해결 순서 → 답장'으로 정리한 화면. 서버에 저장하는 것은 없다.
//   ⚠ 이 파일은 누구나 받을 수 있는 화면 파일이므로 비밀번호·실명·연락처를 절대 적지 말 것.
//   화면의 버튼 이름이나 안내 문구를 바꾸면 여기 설명도 함께 고칠 것.

const SH_GROUPS = [
  { id: "login", name: "로그인" },
  { id: "view", name: "안 보임" },
  { id: "save", name: "저장 안 됨" },
  { id: "risk", name: "위험성평가" },
  { id: "screen", name: "화면 오류" },
];

const SH_GO = {
  users: { label: "계정 목록 관리 열기", route: { name: "manage-users" } },
  approvals: { label: "가입 승인 관리 열기", route: { name: "manage-approvals" } },
  sites: { label: "사업장 정보 관리 열기", route: { name: "manage-sites" } },
  teamSites: { label: "우리 팀 담당 사업장 지정 열기", route: { name: "team-sites" } },
  risk: { label: "위험성평가 열기", route: { name: "risk-assessment" } },
};

const SH_ITEMS = [
  { id: "wrong-pw", group: "login", q: "비밀번호가 맞는데 로그인이 안 돼요",
    sign: "이메일 또는 비밀번호가 올바르지 않습니다.",
    why: "아이디를 다르게 적었거나, 컴퓨터에 저장된 옛 비밀번호가 자동으로 들어간 경우가 많습니다.",
    steps: ["한 번도 로그인한 적이 없는 직원이 여럿 이러면, 계정을 만들 때 쓴 초기 비밀번호와 알려 준 값이 다른 것입니다. 계정 목록 관리의 「초기 비밀번호 맞추기」로 한꺼번에 맞춥니다.", "계정 목록 관리에서 이름으로 찾아 아이디가 맞는지 확인합니다.", "직원에게 자동으로 채워진 비밀번호를 지우고 직접 입력해 보라고 안내합니다.", "그래도 안 되면 아래 '비밀번호를 잊어버렸어요' 순서대로 새로 발급합니다."],
    go: ["users"],
    reply: "아이디와 비밀번호 칸에 자동으로 채워진 글자를 모두 지우고 직접 입력해 주세요. 영어 대문자 잠금(Caps Lock)이 켜져 있는지도 확인 부탁드립니다. 그래도 안 되면 다시 알려 주세요. 새 비밀번호를 발급해 드리겠습니다." },
  { id: "forgot-pw", group: "login", q: "비밀번호를 잊어버렸어요",
    why: "메일로 비밀번호를 다시 받는 기능은 아직 없습니다. 시스템 관리자가 새로 발급해야 합니다.",
    steps: ["먼저 본인이 맞는지 확인합니다. 회사 전화나 그룹웨어로 확인하는 것이 안전합니다.", "계정 목록 관리에서 그 사람을 누릅니다.", "「임시 비번 재발급」을 누르고 확인 창에서 확인을 누릅니다. 그 즉시 예전 비밀번호는 쓸 수 없습니다.", "임시 비밀번호는 한 번만 보이니 창을 닫기 전에 복사해 본인에게만 알려 줍니다. 처음 로그인하면 새 비밀번호를 정하는 화면이 나옵니다.", "처음 만들었을 때의 초기 비밀번호로 맞추려면 「임시 비번 재발급」 대신 「최초 로그인 상태로 되돌리기」를 누릅니다. 이때는 아래 답장 대신 초기 비밀번호로 되돌렸다고 알리고, 바로 로그인해 바꾸게 합니다."],
    go: ["users"],
    reply: "임시 비밀번호를 발급해 드리겠습니다. 로그인하면 새 비밀번호를 정하는 화면이 나옵니다. 소문자와 특수문자를 넣어 8자 이상으로 정해 주세요. 받은 임시 비밀번호는 다른 분과 공유하지 말아 주세요." },
  { id: "locked", group: "login", q: "5번 틀려서 잠겼대요",
    sign: "5회 로그인 실패로 계정이 잠금되었습니다.",
    why: "계정이 실제로 잠긴 것이 아니라, 그 화면에서만 막힌 상태입니다. 관리자가 따로 풀 것은 없습니다.",
    steps: ["직원에게 화면을 새로 고치라고 안내합니다. 시도 횟수가 0으로 돌아갑니다.", "비밀번호가 기억나지 않는다고 하면 새로 발급합니다."],
    go: ["users"],
    reply: "로그인 화면에서 키보드의 F5를 눌러 새로 고친 뒤 다시 로그인해 주세요. 휴대폰이면 인터넷 창을 모두 닫고 다시 열어 주세요. 비밀번호가 기억나지 않으면 알려 주세요. 새로 발급해 드리겠습니다." },
  { id: "pending", group: "login", q: "가입했는데 로그인이 안 돼요",
    sign: "관리자 승인 대기 중인 계정입니다.",
    why: "가입 신청을 아직 승인하지 않았습니다.",
    steps: ["가입 승인 관리에서 이름과 부서를 보고 우리 직원이 맞는지 확인합니다. 부서가 노무지원, 인사, 총무, 회계이면 승인하자마자 전 사업장이 보이니 꼭 확인합니다.", "맞으면 「승인」을 누릅니다.", "승인된 계정은 모두 '팀원' 권한이고 담당 사업장이 비어 있습니다. 계정 목록 관리에서 권한과 소속 본부, 담당 사업장을 정해 줍니다."],
    go: ["approvals", "users"],
    reply: "가입 승인을 처리했습니다. 다시 로그인해 주세요. 담당 사업장이 보이지 않으면 맡고 계신 사업장 이름을 알려 주세요." },
  { id: "inactive", group: "login", q: "휴면 계정 또는 비활성화된 계정이라고 나와요",
    sign: "휴면 계정입니다. / 비활성화된 계정입니다.",
    why: "계정 상태가 '휴면' 또는 '비활성'으로 되어 있습니다. 퇴사자나 담당자 교체로 막아 둔 계정일 수 있습니다.",
    steps: ["지금도 근무하는 직원인지 먼저 확인합니다. 퇴사자라면 그대로 둡니다.", "계정 목록 관리에서 그 사람을 눌러 「휴면 해제」 또는 「활성화」를 누릅니다.", "창을 닫고 위쪽의 「변경사항 저장」을 눌러야 실제로 풀립니다."],
    go: ["users"],
    reply: "계정을 다시 사용할 수 있게 처리했습니다. 다시 로그인해 주세요." },
  { id: "expired", group: "login", q: "계약 기간이 만료됐다고 나와요 (현장 계정)",
    sign: "담당 사업장의 계약 기간이 만료되어 로그인할 수 없습니다.",
    why: "사업장 정보에 적힌 계약 종료일이 지나면 그 현장 계정은 로그인할 수 없습니다.",
    steps: ["계약이 연장된 현장인지 담당자에게 확인합니다.", "사업장 정보 관리에서 그 사업장을 수정해 '계약 종료일'을 새 날짜로 바꿉니다. 기한이 없으면 비워 둡니다.", "계약이 끝난 현장이면 바꾸지 않습니다."],
    go: ["sites"],
    reply: "계약 종료일을 새로 반영했습니다. 다시 로그인해 주세요." },

  { id: "site-none", group: "view", q: "현장 계정에 사업장이 하나도 안 보여요",
    why: "현장 계정은 계정에 지정된 현장 한 곳만 보입니다. 지정이 비어 있으면 아무것도 보이지 않습니다.",
    steps: ["계정 목록 관리에서 그 계정을 누르고 「전체 정보 편집」을 엽니다.", "'소속 본부'를 고르고, '이 계정의 현장'에서 현장 한 곳을 고릅니다.", "저장한 뒤 직원에게 화면을 새로 고치라고 안내합니다. 작성 중인 내용은 먼저 저장하게 합니다."],
    go: ["users"],
    reply: "작성 중인 내용이 있으면 새로 고치기 전에 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 계정에 현장을 지정했습니다. 화면을 새로 고치거나 다시 로그인하면 보입니다." },
  { id: "my-site", group: "view", q: "제가 맡은 사업장이 안 보여요",
    why: "사업장 정보의 담당자 칸에 이름이 없거나, 계정의 담당 사업장에 빠져 있습니다.",
    steps: ["사업장 정보 관리에서 그 사업장의 '사업담당자 (실명)' 칸을 확인합니다.", "비어 있으면 이름을 적어 저장합니다. 같은 본부의 같은 이름인 사업 담당자나 팀원 계정에 자동으로 연결됩니다.", "다른 사람 이름이 있으면 담당이 바뀐 것인지 먼저 확인합니다. 이름을 바꾸면 전 담당자에게서는 이 사업장이 빠집니다. 두 사람이 함께 맡으면 쉼표로 나란히 적습니다.", "이름이 이미 맞는데도 안 보이면 우리 팀 담당 사업장 지정에서 팀과 그 사람을 고르고 사업장을 체크해 저장합니다.", "사업장관리 메뉴 자체가 없다고 하면 '메뉴가 없어요' 항목대로 합니다."],
    go: ["sites", "teamSites"],
    reply: "작성 중인 내용이 있으면 새로 고치기 전에 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 담당 사업장을 연결했습니다. 화면을 새로 고치거나 다시 로그인하면 보입니다." },
  { id: "team-site", group: "view", q: "팀장인데 우리 팀 사업장이 빠졌거나 다른 팀 것이 보여요",
    why: "팀장은 우리 팀 사람이 맡은 사업장을 봅니다. 팀원의 팀 이름이 다르면 빠지고, 담당자 칸이 빈 사업장은 같은 본부 팀장 모두에게 보입니다. 팀장의 팀 칸이 비어 있으면 본부 전체가 보입니다.",
    steps: ["계정 목록 관리에서 팀장의 '팀' 칸이 비어 있지 않은지 보고, 팀원의 '팀' 칸과 소속 본부가 팀장과 같은지 봅니다. 다르면 고치고 「변경사항 저장」을 누릅니다.", "빠진 사업장은 사업장 정보 관리에서 담당자 칸에 팀원 이름이 있는지 봅니다.", "다른 팀 것으로 보이는 사업장은 담당자 칸이 비어 있는지 보고 채웁니다."],
    go: ["users", "sites"],
    reply: "작성 중인 내용이 있으면 새로 고치기 전에 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 팀과 담당자 정보를 고쳤습니다. 화면을 새로 고친 뒤 다시 확인해 주세요. 아직 다르게 보이는 사업장이 있으면 사업장 이름을 알려 주세요." },
  { id: "menu", group: "view", q: "메뉴가 없어요, 접근 권한이 없다고 나와요",
    why: "권한마다 보이는 메뉴가 다릅니다. '팀원' 권한은 공통 메뉴만 보이고, 사업장관리에서는 이행사항 제출현황만 보입니다. 노무지원·인사·총무·회계 팀원은 사업장관리 메뉴가 모두 보입니다. 채용팀과 IT사업본부는 사업장 목록을 보기만 할 수 있습니다. 위험성평가 메뉴는 누구에게나 보입니다.",
    steps: ["계정 목록 관리에서 그 사람의 권한을 확인합니다.", "사업장을 맡은 직원인데 '팀원'으로 되어 있으면 '사업 담당자'로 바꾸고 「변경사항 저장」을 누릅니다.", "소속 본부와 담당 사업장도 함께 정해 줍니다.", "산업재해현황은 관리자급만, 계정이나 권한 관리는 시스템 관리자만 볼 수 있습니다. 이 메뉴를 찾는 것이라면 정상입니다."],
    go: ["users"],
    reply: "작성 중인 내용이 있으면 새로 고치기 전에 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 계정 권한을 확인했습니다. 화면을 새로 고치거나 다시 로그인한 뒤 확인해 주세요. 찾는 메뉴가 계속 없으면 메뉴 이름을 알려 주세요." },

  { id: "same-name", group: "save", q: "같은 이름의 사업장이 이미 있다고 나와요",
    sign: "같은 이름의 사업장이 이미 다른 담당으로 등록되어 있습니다.",
    why: "다른 담당자의 사업장이나 위험성평가에 같은 이름이 이미 있습니다. 남의 자료가 섞이지 않도록 막은 것입니다.",
    steps: ["사업장 정보 관리에서 그 이름을 검색합니다.", "같은 현장이면 새로 만들지 않고, 있는 사업장의 담당자를 바꿉니다. 바꾸면 전 담당자에게는 안 보이니, 함께 맡으면 이름을 쉼표로 나란히 적습니다.", "다른 현장이면 구분되는 이름으로 등록하게 합니다. 예: 뒤에 지역이나 건물 이름 붙이기", "검색해도 없으면 다른 본부가 그 이름으로 위험성평가를 먼저 쓴 것일 수 있습니다. 같은 현장인지 확인한 뒤 등록합니다."],
    go: ["sites"],
    reply: "같은 이름의 사업장이 이미 있어서 등록되지 않은 것입니다. 이미 있는 현장과 같은 곳인지 주소를 알려 주시면 확인해서 처리하겠습니다." },
  { id: "other-hq", group: "save", q: "다른 본부로는 등록하거나 옮길 수 없다고 나와요",
    sign: "다른 본부의 사업장으로는 등록하거나 옮길 수 없습니다.",
    why: "일반 직원은 자기 본부의 사업장만 등록할 수 있습니다. 계정의 소속 본부가 비어 있어도 이 안내가 나옵니다.",
    steps: ["계정 목록 관리에서 그 사람의 '소속 본부'가 비어 있는지 봅니다. 비어 있으면 지정합니다.", "정말 다른 본부로 옮겨야 하는 사업장이면 관리자가 사업장 정보 관리에서 직접 바꿉니다."],
    go: ["users", "sites"],
    reply: "계정의 소속 본부를 확인하겠습니다. 다른 본부로 옮겨야 하는 사업장이면 사업장 이름과 옮길 본부를 알려 주세요. 본사에서 처리하겠습니다." },

  { id: "busy", group: "save", q: "접속이 몰렸다거나 서버에 저장하지 못했다고 나와요",
    sign: "지금 접속이 몰려 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요. / 서버에 저장하지 못했습니다. 잠시 뒤 다시 저장해 주세요. / max clients reached",
    why: "여러 사람이 한꺼번에 써서 서버가 잠깐 바쁜 상태일 수 있습니다. 내용이 저장되지 않았을 수 있습니다.",
    steps: ["화면을 닫거나 새로 고치지 말고 1분쯤 기다리라고 안내합니다. 새로 고치면 저장되지 않은 내용이 사라질 수 있습니다.", "새로 등록하던 것이면 목록에 이미 있는지 관리자가 먼저 봅니다. 있으면 다시 누르지 않게 합니다.", "없거나 고치던 것이면 저장을 다시 누르게 합니다.", "여러 명이 계속 같으면 시스템 문제입니다. 시간과 화면 이름을 적어 개발 담당에게 전달합니다."],
    go: [],
    reply: "서버가 잠깐 바빠 저장되지 않았을 수 있습니다. 화면을 닫거나 새로 고치지 말고 1분쯤 뒤에 저장을 다시 눌러 주세요. 새 사업장이나 계정을 등록하던 중이었다면 두 번 등록될 수 있으니, 다시 누르기 전에 이름을 먼저 알려 주세요. 계속 같으면 시간과 화면 이름을 알려 주세요." },

  { id: "risk-other-pc", group: "risk", q: "작성한 평가가 다른 컴퓨터에서 안 보여요",
    why: "평가에 적은 사업장명이 등록된 이름과 글자가 다르거나, 그 사업장이 계정에 연결되어 있지 않으면 다른 컴퓨터에서 보이지 않습니다. 띄어쓰기 차이는 괜찮습니다.",
    steps: ["작성한 컴퓨터에서 인터넷 사용 기록을 지우지 말라고 먼저 안내합니다. 내용이 그 컴퓨터에 남아 있습니다.", "평가에 적은 사업장명을 받아 사업장 정보 관리에 같은 이름이 있는지 검색합니다.", "등록되지 않은 현장이면 평가에 적은 이름 그대로 등록하고 담당자를 지정합니다.", "이미 조금 다른 이름으로 등록되어 있으면 새로 등록하지 않습니다. 등록된 이름으로 평가를 새로 만들어 내용을 옮겨 적게 합니다."],
    go: ["sites", "risk"],
    reply: "작성하신 컴퓨터에는 내용이 남아 있으니 인터넷 사용 기록을 지우지 말아 주세요. 평가에 적은 사업장 이름을 그대로 알려 주시면 확인하겠습니다." },
  { id: "risk-kept", group: "risk", q: "'따로 보관한 위험성평가 내용'이라고 나와요",
    sign: "따로 보관한 위험성평가 내용 / 서버에 저장하지 못해 따로 보관한 내용이 있습니다.",
    why: "서버에 저장하지 못한 사이에 다른 컴퓨터나 다른 사람이 같은 부분을 고쳤습니다. 어느 쪽도 지우지 않고 둘 다 남겨 둔 상태입니다.",
    steps: ["지금 화면에 보이는 것은 서버의 내용입니다. 그 평가를 열어 내용을 확인하게 합니다.", "보관한 내용을 쓰려면 위험성평가 첫 화면에서 「보관한 내용으로 바꾸기」를 누릅니다. 서버에도 저장되어 다른 사람에게도 보입니다. 바꾸기 전 내용도 보관되므로 다시 누르면 되돌아갑니다.", "지금 내용이 맞으면 「지금 내용 쓰기」를 누르고 「지우기」를 누릅니다. 지운 내용은 되돌릴 수 없습니다."],
    go: ["risk"],
    reply: "작성하신 내용은 없어지지 않았습니다. 다른 곳에서도 같은 부분을 고쳐서 둘 다 남겨 둔 것입니다. 저장하셨던 그 컴퓨터에서 위험성평가 첫 화면을 열고, 「보관한 내용으로 바꾸기」를 누르면 저장하셨던 내용이 나옵니다. 이때 서버에도 저장되어 다른 사람에게도 보이고, 한 번 더 누르면 되돌아갑니다. 어느 쪽을 쓸지 정하기 전에는 「지우기」를 누르지 말아 주세요." },
  { id: "risk-scope", group: "risk", q: "담당 사업장의 평가가 아니라서 저장되지 않았다고 나와요",
    sign: "담당 사업장의 위험성평가가 아니라서 서버에 저장되지 않았습니다.",
    why: "그 사업장이 계정에 연결되어 있지 않습니다. 지금 쓴 내용은 그 컴퓨터에만 있습니다.",
    steps: ["먼저 직원에게 작성한 화면을 닫거나 새로 고치지 말라고 안내합니다. 저장을 누른 내용은 그 컴퓨터에 남아 있지만, 저장을 누르지 않은 내용은 닫으면 사라집니다.", "그 직원이 맡은 사업장이 맞는지 확인합니다.", "맞으면 담당 사업장으로 지정합니다. 현장 계정은 계정 편집의 '이 계정의 현장'에서 지정합니다.", "직원에게 새로 고치지 말고 그 화면에서 바로 저장하라고 안내합니다. 여러 단계를 썼다면 단계마다 저장합니다."],
    go: ["teamSites", "users"],
    reply: "담당 사업장을 연결했습니다. 화면을 새로 고치거나 닫지 말고, 작성하신 화면에서 바로 저장을 눌러 주세요. 여러 단계를 쓰셨으면 단계마다 저장해 주세요. 이미 화면을 닫으셨다면 다시 열기 전에 먼저 알려 주세요." },
  { id: "risk-template", group: "risk", q: "표준 평가를 고칠 수 없어요",
    why: "표준 평가는 모두가 보고 가져다 쓰는 자료라 시스템 관리자만 고칠 수 있습니다. 정상입니다.",
    steps: ["직원에게 표준을 직접 고치지 말고, 위험성평가 첫 화면의 '우리 사업장으로 가져오기'로 가져와서 고치라고 안내합니다.", "표준 내용 자체가 틀렸다면 시스템 관리자가 고칩니다."],
    go: ["risk"],
    reply: "표준 평가는 직접 고칠 수 없습니다. 위험성평가 첫 화면에서 '우리 사업장으로 가져오기'를 누른 뒤 고쳐 주세요." },
  { id: "risk-delete", group: "risk", q: "위험성평가 삭제 버튼이 없어요",
    why: "팀원과 교육 담당은 본인이 만든 평가만 지울 수 있습니다. 2026년 12월 24일 전에 만든 평가는 누가 만들었는지 기록이 없어 관리자가 지워야 합니다. 임원과 열람 전용은 보기만 합니다.",
    steps: ["정말 지워야 하는 평가인지 확인합니다. 지우면 모든 사람의 화면에서 없어지고 되살릴 수 없습니다.", "맞으면 그 사업장의 담당자나 관리자가 위험성평가 목록에서 삭제합니다."],
    go: ["risk"],
    reply: "이 계정에서는 본인이 만든 위험성평가만 삭제할 수 있습니다. 지울 평가의 사업장 이름과 연도를 알려 주시면 확인한 뒤 삭제해 드리겠습니다." },
  { id: "field-delete", group: "save", q: "교육일지나 MSDS 관리대장을 지울 수 없어요",
    why: "교육일지와 MSDS 관리대장은 시스템 관리자와 그 사업장 담당자만 지울 수 있습니다. 교육일지는 교육 담당도 지울 수 있습니다. 안전관리자는 고칠 수만 있습니다.",
    steps: ["그 사업장을 맡은 사람인지 확인합니다.", "맞으면 계정 목록 관리에서 그 사람의 담당 사업장에 넣어 줍니다.", "담당자가 아니면 시스템 관리자가 확인하고 지웁니다. 지우면 되살릴 수 없습니다."],
    go: ["users"],
    reply: "이 자료는 그 사업장 담당자만 지울 수 있습니다. 사업장 이름과 지울 자료를 알려 주시면 확인한 뒤 도와드리겠습니다." },
  { id: "risk-hidden", group: "risk", q: "전에 보이던 위험성평가가 안 보여요",
    why: "이제 본인이 만든 평가와 담당 사업장의 평가만 보입니다. 자료가 지워진 것은 아닙니다. 팀장은 우리 팀, 본부를 보는 계정은 그 본부 것이 보입니다.",
    steps: ["그 사업장을 맡은 사람인지 확인합니다.", "맞으면 계정 목록 관리에서 그 사람의 담당 사업장에 넣어 줍니다.", "그 사람이 화면을 새로 고치면 평가가 다시 보입니다.", "등록되지 않은 사업장 이름으로 쓴 예전 평가는 담당 사업장에 넣어도 안 보입니다. 관리자 계정으로 찾아 내용을 전해 주세요."],
    go: ["users"],
    reply: "자료는 지워지지 않았습니다. 이제 본인이 만든 평가와 담당 사업장의 평가만 보입니다. 맡고 계신 사업장 이름을 알려 주시면 확인한 뒤 볼 수 있게 해 드리겠습니다." },
  { id: "risk-readonly", group: "risk", q: "열람 전용이라 저장할 수 없다고 나와요",
    sign: "이 계정은 열람 전용이라 위험성평가를 저장할 수 없습니다.",
    why: "'임원'과 '열람 전용' 권한은 보기만 할 수 있습니다.",
    steps: ["직접 작성해야 하는 사람인지 확인합니다.", "맞으면 계정 목록 관리에서 권한을 바꾸고 「변경사항 저장」을 누릅니다. 보통 '사업 담당자'로 바꿉니다. 안전관리자 같은 관리자급은 전체 자료가 열리니 주지 않습니다.", "소속 본부와 담당 사업장도 함께 정해 줍니다."],
    go: ["users"],
    reply: "지금 계정은 보기만 할 수 있는 권한입니다. 직접 작성하셔야 하면 맡고 계신 업무와 사업장을 알려 주세요. 권한을 확인하겠습니다." },
  { id: "risk-net", group: "risk", q: "인터넷이 끊겼다거나 저장 공간이 가득 찼다고 나와요",
    sign: "저장이 서버에 올라가지 않았습니다. / 이 브라우저의 저장 공간이 가득 차 저장하지 못했습니다.",
    why: "그 컴퓨터의 인터넷이나 저장 공간 문제입니다. 관리자가 바꿀 것은 없습니다.",
    steps: ["화면을 닫거나 새로 고치지 말라고 먼저 안내합니다. 저장되지 않은 내용이 사라질 수 있습니다.", "인터넷 문제면 연결을 확인하고 다시 저장하게 합니다.", "저장 공간 문제면 넣은 사진 수를 줄이고 다시 저장하게 합니다."],
    go: [],
    reply: "작성 중인 화면을 닫거나 새로 고치지 말아 주세요. 인터넷이 연결되어 있는지 확인하고 다시 저장을 눌러 주세요. 저장 공간이 가득 찼다고 나오면 넣은 사진을 몇 장 줄인 뒤 저장해 주세요." },
  { id: "risk-nofit", group: "risk", q: "저장 공간이 가득 차서 일부 위험성평가를 불러오지 못했다고 나와요",
    sign: "일부 위험성평가를 불러오지 못했습니다. / 저장 공간이 가득 차서 저장하지 않았습니다.",
    why: "사진이 많은 평가를 여러 개 열어 그 컴퓨터의 브라우저 저장 공간이 찼습니다. 서버의 내용은 그대로 있습니다. 비어 보이는 칸에 새로 써서 서버 내용을 덮지 않도록 저장을 막은 것입니다.",
    steps: ["서버의 내용은 지워지지 않았다고 먼저 안내합니다.", "지금 쓰던 글이 있으면 다른 곳에 옮겨 적게 합니다. 저장되지 않은 글입니다.", "다른 컴퓨터나 다른 브라우저로 로그인해 그 평가를 열고 작성하게 합니다.", "인터넷 사용 기록은 지우지 말라고 합니다. 아직 서버에 올라가지 않은 내용이 그 컴퓨터에만 있을 수 있습니다."],
    go: ["risk"],
    reply: "서버에 저장된 내용은 그대로 있습니다. 이 컴퓨터의 저장 공간이 가득 차 다 보이지 않는 것입니다. 지금 쓰던 글이 있으면 따로 적어 두시고, 다른 컴퓨터에서 로그인해 작성해 주세요. 인터넷 사용 기록은 지우지 말아 주세요." },

  { id: "old-screen", group: "screen", q: "예전 화면이 그대로 보여요, 바뀐 기능이 없어요",
    why: "컴퓨터가 예전 화면을 기억하고 있습니다.",
    steps: ["직원에게 작성 중인 내용을 저장한 뒤 키보드의 Ctrl, Shift, R을 함께 누르라고 안내합니다.", "그래도 같으면 화면 맨 아래의 '화면 버전'을 물어봅니다.", "이 화면 아래쪽의 버전과 다르면 인터넷 창을 모두 닫고 다시 열게 합니다."],
    go: [],
    reply: "작성 중인 내용이 있으면 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 문제가 없으면 키보드에서 Ctrl, Shift, R 세 개를 함께 눌러 주세요. 휴대폰이면 인터넷 창을 모두 닫고 다시 열어 주세요. 그래도 같으면 화면 맨 아래에 있는 '화면 버전'을 알려 주세요." },
  { id: "empty-list", group: "screen", q: "목록이 비어 있거나 계속 불러오는 중이에요",
    sign: "서버 응답이 늦거나 실패해서 일부 목록이 비어 보일 수 있습니다.",
    why: "서버가 잠깐 늦은 경우가 많습니다. 등록한 자료가 지워진 것은 아닙니다.",
    steps: ["1분쯤 뒤 새로 고치라고 안내합니다. 작성 중인 내용은 먼저 저장하게 합니다.", "내 화면에서도 같은지 확인합니다.", "나는 괜찮고 그 사람만 비어 있으면 '제가 맡은 사업장이 안 보여요'를 봅니다.", "여러 명이 계속 같으면 시스템 문제입니다. 아래 '여기에 없는 문의'의 내용을 받아 개발 담당에게 전달합니다."],
    go: [],
    reply: "작성 중인 내용이 있으면 새로 고치기 전에 먼저 저장해 주세요. 저장이 안 된다고 나오면 새로 고치지 말고 알려 주세요. 서버가 잠시 늦어진 것일 수 있습니다. 등록한 자료가 지워진 것은 아닙니다. 1분쯤 뒤에 F5를 눌러 새로 고쳐 주세요. 휴대폰이면 인터넷 창을 모두 닫고 다시 열어 주세요. 계속 비어 있으면 어느 화면인지 알려 주세요." },
];

const SH_ASK = "확인을 위해 아래 내용을 알려 주세요.\n1. 이름과 로그인 아이디 (비밀번호는 보내지 마세요)\n2. 어느 메뉴에서 무엇을 눌렀는지\n3. 화면에 나온 안내 문구 또는 화면 사진\n4. 언제부터 그랬는지\n5. 다른 사람도 같은지";

const StaffHelpView = ({ onNav, openId }) => {
  const [q, setQ] = React.useState("");
  const [group, setGroup] = React.useState("all");
  const [open, setOpen] = React.useState(openId || "");
  const [copied, setCopied] = React.useState("");      // 방금 복사한 항목
  const [copyFail, setCopyFail] = React.useState("");  // 복사가 막힌 항목(직접 선택하도록 안내)

  // 고치는 화면에 갔다가 돌아오면 보던 항목으로 이동
  React.useEffect(() => {
    const el = openId && document.getElementById("sh-" + openId);
    if (el) el.scrollIntoView({ block: "center" });
  }, []);

  const flat = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
  const words = q.trim().split(/\s+/).filter(Boolean).map(flat);
  const shown = SH_ITEMS.filter((it) => {
    if (group !== "all" && it.group !== group) return false;
    const text = flat([it.q, it.sign, it.why, ...it.steps].join(" "));
    return words.every((w) => text.includes(w));
  });

  const copy = async (id, text) => {
    setCopied(""); setCopyFail("");
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied((c) => (c === id ? "" : c)), 2500); }
    catch (e) { setCopyFail(id); }
  };

  const replyBox = (id, text) => (
    <div className="sh-reply">
      <div className="sh-reply-hd">
        <b>직원에게 보낼 답장</b>
        <button className="btn btn-secondary btn-sm" onClick={() => copy(id, text)}>
          {copied === id ? <><Icon name="check" size={13} /> 복사했습니다</> : "답장 복사"}
        </button>
      </div>
      <p>{text}</p>
      {copyFail === id && <p className="sh-fail" role="alert">복사하지 못했습니다. 위 글을 마우스로 끌어 선택한 뒤 복사해 주세요.</p>}
    </div>
  );

  return (
    <div className="content">
      <div className="content-hd">
        <div>
          <h1 className="content-title">직원 문의 해결</h1>
          <div className="content-sub">직원이 자주 묻는 것과 해결 순서를 모았습니다. 문의를 누르면 원인, 할 일, 보낼 답장이 나옵니다.</div>
        </div>
      </div>

      <input className="field-input" type="search" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="직원이 한 말이나 화면 문구로 찾기" aria-label="문의 찾기" />
      <div className="sh-tabs" role="group" aria-label="문의 종류">
        {[{ id: "all", name: "전체" }, ...SH_GROUPS].map((g) => (
          <button key={g.id} className={"btn btn-sm " + (group === g.id ? "btn-primary" : "btn-secondary")}
            aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</button>
        ))}
      </div>

      {shown.length === 0 && (
        <div className="card sh-empty">
          <p>맞는 문의가 없습니다. 다른 말로 찾거나 아래 '여기에 없는 문의'를 이용해 주세요.</p>
          <button className="btn btn-secondary btn-sm" onClick={() => { setQ(""); setGroup("all"); }}>전체 보기</button>
        </div>
      )}

      {SH_GROUPS.map((g) => {
        const list = shown.filter((it) => it.group === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} className="sh-sec">
            <h2>{g.name}</h2>
            <div className="card sh-list">
              {list.map((it) => {
                const on = open === it.id;
                return (
                  <div key={it.id} id={"sh-" + it.id} className="sh-item">
                    <button className="sh-q" aria-expanded={on} onClick={() => setOpen(on ? "" : it.id)}>
                      <span>{it.q}</span>
                      <span className={"sh-arrow" + (on ? " on" : "")}><Icon name="chevron-right" size={16} /></span>
                    </button>
                    {on && (
                      <div className="sh-a">
                        {it.sign && <p className="sh-sign"><b>화면에 나오는 문구</b> {it.sign}</p>}
                        <p><b>원인</b> {it.why}</p>
                        <b>해결 순서</b>
                        <ol>{it.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                        {(it.go || []).length > 0 && (
                          <div className="sh-go">
                            {it.go.map((k, i) => (
                              <button key={k} className={"btn btn-sm " + (i === 0 ? "btn-primary" : "btn-secondary")}
                                onClick={() => onNav({ ...SH_GO[k].route, back: { name: "staff-help", open: it.id }, backLabel: "직원 문의 해결" })}>
                                {SH_GO[k].label}
                              </button>
                            ))}
                          </div>
                        )}
                        {replyBox(it.id, it.reply)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="sh-sec">
        <h2>여기에 없는 문의</h2>
        <div className="card sh-a sh-ask">
          <p>아래 내용을 먼저 받아 두면 원인을 훨씬 빨리 찾을 수 있습니다.</p>
          {replyBox("ask", SH_ASK)}
          <p className="sh-ver">지금 화면 버전: {window.WV_BUILD || "확인 안 됨"}</p>
        </div>
      </section>

      <style>{`
        .sh-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 4px; }
        .sh-sec { margin-top: 24px; }
        .sh-sec h2 { font-size: 17px; font-weight: 700; margin: 0 0 10px; color: var(--fg); }
        .sh-list { padding: 0; overflow: hidden; }
        .sh-item + .sh-item { border-top: 1px solid var(--line); }
        .sh-q { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left;
                padding: 15px 18px; background: none; border: 0; cursor: pointer; font: inherit; font-size: 15px; font-weight: 600; color: var(--fg); }
        .sh-q:hover { background: var(--bg-sunk); }
        .sh-q:focus-visible, .sh-tabs .btn:focus-visible, .sh-a .btn:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
        .sh-arrow { flex: none; display: inline-flex; color: var(--fg-3); }
        .sh-arrow.on { transform: rotate(90deg); }
        .sh-a { padding: 10px 18px 18px; font-size: 14px; line-height: 1.7; color: var(--fg-2); }
        .sh-a b { color: var(--fg); }
        .sh-a p { margin: 0 0 10px; }
        .sh-a p > b { margin-right: 6px; }
        .sh-a ol { margin: 4px 0 14px; padding-left: 22px; }
        .sh-a li { margin: 3px 0; }
        .sh-go { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
        .sh-reply { background: var(--bg-sunk); border-radius: var(--r-md); padding: 12px 14px; }
        .sh-reply-hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
        .sh-reply .btn { display: inline-flex; align-items: center; gap: 6px; flex: none; }
        .sh-reply p { margin: 0; white-space: pre-line; }
        .sh-reply .sh-fail { margin-top: 8px; padding-left: 8px; border-left: 3px solid var(--danger); color: var(--fg); font-weight: 600; }
        .sh-ask { padding-top: 16px; }
        .sh-a .sh-ver { margin: 12px 0 0; color: var(--fg-3); }
        .sh-empty { margin-top: 20px; padding: 28px 18px; text-align: center; font-size: 14px; color: var(--fg-2); }
      `}</style>
    </div>
  );
};

Object.assign(window, { StaffHelpView });
