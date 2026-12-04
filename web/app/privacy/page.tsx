import type { Metadata } from "next";
import { IssuesLink, LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "DayLine 이 어떤 정보를 왜 모으고, 누가 볼 수 있으며, 어디에 얼마나 보관하는지 설명합니다.",
};

// 로그인 없이 보는 개인정보처리방침 (구글 OAuth 동의 화면에 거는 주소)
export default function PrivacyPage() {
  return (
    <LegalPage title="개인정보처리방침" other={{ href: "/terms", label: "서비스 약관" }}>
      <p>
        DayLine(이하 “서비스”)은 팀이 프로젝트마다 할 일과 작업 기록을 함께 보는 도구입니다. 이 방침은 서비스가 어떤 정보를
        왜 모으고, 누가 볼 수 있으며, 어디에 얼마나 보관하는지 설명합니다.
      </p>

      <LegalSection id="collect" title="1. 수집하는 정보">
        <ul>
          <li>
            <strong>로그인 정보</strong>: 이메일 주소. 비밀번호는 인증 서비스(Supabase Auth)가 처리하며, DayLine 은 비밀번호를
            평문으로 저장하지 않습니다.
          </li>
          <li>
            <strong>구글 로그인을 쓰는 경우</strong>: 구글 계정의 이름과 이메일 주소. 이름은 처음 프로필을 만들 때 입력 칸에 미리
            채우는 데만 씁니다.
          </li>
          <li>
            <strong>프로필</strong>: 직접 입력한 깃허브 아이디, 이름, 기본 직군.
          </li>
          <li>
            <strong>프로젝트 데이터</strong>: 프로젝트 이름과 설명, 프로젝트 팀원 정보(직군 · 관리자 여부 · 나간 시각), 할 일,
            작업 기록과 메모, 초대 링크와 초대(초대받은 사람의 이메일 또는 깃허브 아이디 포함).
          </li>
          <li>
            <strong>Claude 연결 키</strong>: 키 자체는 저장하지 않고 SHA-256 해시값과 키 이름, 만든 시각 · 폐기 시각 · 마지막 사용
            시각만 저장합니다.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="purpose" title="2. 이용 목적">
        <ul>
          <li>로그인과 계정 확인</li>
          <li>내가 속한 프로젝트 안에서 팀의 할 일 · 진행률 · 작업 기록을 보여 주기</li>
          <li>프로젝트 초대를 보내고 받기</li>
          <li>Claude(MCP)로 할 일과 작업 기록을 대신 남기거나 조회하기</li>
        </ul>
        <p>광고를 보여 주지 않으며, 정보를 판매하지 않습니다. 제3자 분석 · 추적 도구도 쓰지 않습니다.</p>
      </LegalSection>

      <LegalSection id="access" title="3. 볼 수 있는 사람">
        <p>
          프로젝트 데이터는 <strong>같은 프로젝트의 현재 팀원</strong>만 볼 수 있습니다. 초대 링크 관리, 팀원 내보내기 같은 관리
          기능은 그 프로젝트의 관리자만 쓸 수 있고, 초대는 관리자와 초대받은 본인이 볼 수 있습니다. 그 밖의 사람은 볼 수
          없습니다.
        </p>
        <p>
          이 제한은 화면뿐 아니라 데이터베이스에서도 행 단위 보안 규칙(RLS)으로 적용되어, 다른 프로젝트의 데이터는 요청 자체가
          거부됩니다.
        </p>
      </LegalSection>

      <LegalSection id="processors" title="4. 저장 위치와 처리를 맡기는 곳">
        <ul>
          <li>
            <strong>Supabase</strong>: 데이터베이스와 로그인 처리. 데이터베이스는 서울 리전(<span className="whitespace-nowrap">ap-northeast-2</span>)에 있습니다.
          </li>
          <li>
            <strong>Vercel</strong>: 웹사이트 호스팅.
          </li>
          <li>
            <strong>Google</strong>: 구글 로그인을 선택한 경우의 계정 인증.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="retention" title="5. 보관과 삭제">
        <ul>
          <li>프로젝트에서 나가도 내가 쓴 할 일과 작업 기록은 팀을 위해 그 프로젝트에 남습니다.</li>
          <li>프로젝트 관리자는 팀원을 내보낼 때 그 사람의 데이터를 남기거나 함께 지울 수 있습니다.</li>
          <li>프로젝트를 삭제하면 그 프로젝트의 할 일 · 작업 기록 · 팀원 정보 · 초대가 함께 삭제됩니다.</li>
          <li>Claude 연결 키는 “Claude 연결 키” 화면에서 언제든 폐기할 수 있습니다.</li>
          <li>
            계정 삭제를 원하면 <IssuesLink />로 요청해 주세요. 확인 후 계정과 프로필을 삭제합니다. 요청 글에는 개인정보를 적지
            말아 주세요.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="cookies" title="6. 쿠키와 브라우저 저장소">
        <p>
          로그인 상태를 유지하는 세션 쿠키만 씁니다. 화면 모드(밝게 · 어둡게) 설정은 브라우저의 localStorage 에만 저장되며 서버로
          보내지 않습니다.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="7. 문의">
        <p>
          개인정보에 관한 문의, 열람 · 정정 · 삭제 요청은 <IssuesLink />에 남겨 주세요.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="8. 방침의 변경">
        <p>이 방침을 바꾸면 이 페이지에 새 내용과 최종 수정일을 게시합니다.</p>
      </LegalSection>
    </LegalPage>
  );
}
