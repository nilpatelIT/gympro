import AssistantChat from "../../components/AssistantChat";
import AiUsageMeter from "../../components/AiUsageMeter";

const EXAMPLES = [
  "Who is most likely to leave, and how much money is at risk?",
  "How much did we earn and spend this month?",
  "Which memberships end this week?",
  "When is the gym quietest on Saturdays?",
  "Did contacting at-risk members work?",
  "How is the gym doing overall?",
];

export default function AskGym() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ask your gym</h1>
          <p>Ask a question in plain words. The assistant looks up your live data with read-only tools and tells you what it used.</p>
        </div>
                <AiUsageMeter />
      </div>
      <AssistantChat
      history
        examples={EXAMPLES}
        placeholder="Ask about members, money, renewals, crowd…"
        footer="Answers come from your data through read-only tools; the assistant cannot change anything. Member names (not phone numbers or emails) are sent to the AI service to write each answer. Churn figures are model estimates. Check important numbers before acting on them."
      />
    </>
  );
}