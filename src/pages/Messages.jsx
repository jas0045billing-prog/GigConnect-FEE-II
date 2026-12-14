import { useSearchParams } from "react-router-dom";
import ChatBox from "../components/ChatBox";

function Messages() {
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get("projectId");
  const freelancerId = searchParams.get("freelancerId");

  return (
    <div className="page messages-page">
      <div className="section-heading" style={{ marginBottom: "20px" }}>
        <div>
          <p className="section-label">DIRECT MESSAGING</p>
          <h1>Messages & Project Chat</h1>
          <p style={{ color: "var(--text-muted)", marginTop: "4px" }}>
            Discuss project requirements, share updates, and finalize details
            in real time.
          </p>
        </div>
      </div>

      <ChatBox
        initialProjectId={projectId}
        initialFreelancerId={freelancerId}
      />
    </div>
  );
}

export default Messages;
