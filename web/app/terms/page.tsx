import type { Metadata } from "next";
import { IssuesLink, LEGAL_UPDATED, LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "서비스 약관",
  description: "dayLine 을 쓸 때 지켜야 할 약속과 서비스의 책임 범위를 설명합니다.",
};

// 로그인 없이 보는 서비스 약관 (구글 OAuth 동의 화면에 거는 주소)
export default function TermsPage() {
  return (
    <LegalPage title="서비스 약관" other={{ href: "/privacy", label: "개인정보처리방침" }}>
      <p>dayLine(이하 “서비스”)을 쓰면 아래 약관에 동의한 것으로 봅니다.</p>

      <LegalSection id="service" title="1. 서비스">
        <p>
          서비스는 학생 · 팀 프로젝트의 할 일과 작업 기록을 프로젝트마다 함께 보는 도구입니다. 무료로 제공되며, 있는 그대로(as-is)
          제공되어 특정 목적에 맞는다거나 오류가 없다는 보증을 하지 않습니다.
        </p>
      </LegalSection>

      <LegalSection id="account" title="2. 계정">
        <ul>
          <li>계정은 본인만 쓰고 다른 사람과 공유하지 않습니다.</li>
          <li>Claude 연결 키는 비밀번호처럼 다룹니다. 남에게 알려 주거나 공개된 곳에 올리지 말고, 노출됐다면 바로 폐기합니다.</li>
        </ul>
      </LegalSection>

      <LegalSection id="use" title="3. 지켜야 할 것">
        <ul>
          <li>불법이거나 다른 사람의 권리를 침해하는 내용을 올리지 않습니다.</li>
          <li>내가 속하지 않은 프로젝트의 데이터에 접근하려 시도하지 않습니다.</li>
          <li>스팸성 초대, 자동화된 대량 요청 등 서비스를 남용하지 않습니다.</li>
        </ul>
      </LegalSection>

      <LegalSection id="content" title="4. 콘텐츠">
        <p>
          할 일, 작업 기록, 메모 등 이용자가 쓴 내용의 권리는 이용자에게 있습니다. 이용자는 서비스가 그 내용을 저장하고 같은 프로젝트
          팀원에게 보여 주는 데 필요한 범위에서 쓸 수 있도록 허락합니다.
        </p>
      </LegalSection>

      <LegalSection id="admin" title="5. 프로젝트 관리자">
        <p>
          프로젝트 관리자는 팀원을 초대하거나 내보낼 수 있고(내보낼 때 그 사람의 데이터를 남기거나 지울 수 있습니다), 프로젝트를
          삭제할 수 있습니다. 프로젝트를 삭제하면 그 안의 데이터도 함께 삭제됩니다.
        </p>
      </LegalSection>

      <LegalSection id="end" title="6. 이용 중지">
        <p>
          이용자는 언제든 프로젝트에서 나갈 수 있고, 계정 삭제를 요청할 수 있습니다. 서비스는 이 약관을 어기거나 서비스를 남용하는
          계정의 이용을 중지할 수 있습니다.
        </p>
      </LegalSection>

      <LegalSection id="change" title="7. 서비스의 변경과 종료">
        <p>서비스의 기능은 바뀔 수 있으며, 서비스 제공이 중단되거나 종료될 수 있습니다.</p>
      </LegalSection>

      <LegalSection id="liability" title="8. 책임의 제한">
        <p>
          법이 허용하는 범위에서, 서비스는 서비스 이용 또는 이용하지 못한 것으로 생긴 손해나 데이터 손실에 책임을 지지 않습니다.
          중요한 내용은 따로 보관해 주세요.
        </p>
      </LegalSection>

      <LegalSection id="law" title="9. 준거법">
        <p>이 약관은 대한민국 법에 따릅니다.</p>
      </LegalSection>

      <LegalSection id="contact" title="10. 문의와 시행일">
        <p>
          문의는 <IssuesLink />에 남겨 주세요. 이 약관은 {LEGAL_UPDATED}부터 시행합니다. 약관을 바꾸면 이 페이지에 새 내용과
          시행일을 게시합니다.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
