import AssistantChat from "../../components/AssistantChat";

const EXAMPLES = [
  "How many days are left on my plan?",
  "How is my week going?",
  "What is my workout today?",
  "What weights should I lift next session?",
  "Am I making progress on my lifts?",
  "What is on my meal plan?",
  "When is the gym quiet?",
];

export default function MemberAssistant() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pulse</h1>
          <p>Ask about your plan, visits, workouts, targets and meals. It only sees your own information.</p>
        </div>
      </div>
      <AssistantChat
        history
        endpoint="/me/assistant/chat"
        examples={EXAMPLES}
        placeholder="Ask about your plan, workouts, meals…"
        maxLength={1000}
        typing="Checking your information…"
        footer="The assistant reads your own gym information and cannot change anything. Your first name and fitness details are sent to an AI service to write each answer. General tips are not medical advice: for pain, injury or health conditions, speak to your trainer or a doctor."
      />
    </>
  );
}