// Settings for "Pulse", the floating assistant members see on every page. Same panel as the admin one, different data.
const BASIC = ["How many days are left on my plan?", "How is my week going?", "What is my workout today?"];

export const PULSE = {
  title: "Pulse",
  endpoint: "/me/assistant/chat",
  idleText: "Knows only your own gym info",
  placeholder: "Ask about your plan, workouts, meals…",
  label: "Ask Pulse",
  hideOn: "/member/assistant",
  icon: "pulse",
  maxLength: 1000,
  typing: "Checking your information…",
  footer: "Pulse only reads your own gym information and cannot change anything. General tips are not medical advice: for pain or injury, ask your trainer or a doctor.",
  fallback: BASIC,
  byPage: [
    ["/member/workout", ["What is my workout today?", "What weights should I lift next session?", "Am I making progress on my lifts?"]],
    ["/member/exercises", ["What is my workout today?", "What weights should I lift next session?", "How is my week going?"]],
    ["/member/progress", ["Am I making progress on my lifts?", "How is my week going?", "What weights should I lift next session?"]],
    ["/member/attendance", ["How is my week going?", "How many days are left on my plan?", "When is the gym quiet?"]],
    ["/member/insights", ["How is my week going?", "Am I making progress on my lifts?", "When is the gym quiet?"]],
    ["/member/coach", ["What weights should I lift next session?", "Am I making progress on my lifts?", "How is my week going?"]],
    ["/member/meals", ["What is on my meal plan?", "How is my week going?", "What is my workout today?"]],
    ["/member/crowd", ["When is the gym quiet?", "How is my week going?", "What is my workout today?"]],
    ["/member/profile", ["How many days are left on my plan?", "How is my week going?", "What is my workout today?"]],
  ],
};

// Same panel for trainers. It only sees the members assigned to the logged-in trainer.
export const TRAINER_PULSE = {
  title: "Pulse",
  endpoint: "/trainer/assistant/chat",
  idleText: "Knows only your own members",
  placeholder: "Ask about your members, approvals, renewals…",
  label: "Ask Pulse",
  hideOn: "/__never__",
  icon: "pulse",
  maxLength: 1000,
  typing: "Checking your members…",
  footer: "Pulse only reads information about your assigned members and cannot change anything. Approve and assign from the normal pages.",
  fallback: ["Who needs my attention today?", "Whose membership ends this week?", "What do I need to approve?"],
  byPage: [
    ["/trainer/members", ["Who has no workout plan?", "Who has not visited for 10 days?", "Whose membership ends this week?"]],
    ["/trainer/suggestions", ["What do I need to approve?", "Who needs my attention today?", "Who has no workout plan?"]],
    ["/trainer/meal-plans", ["What do I need to approve?", "Who needs my attention today?", "Whose membership ends this week?"]],
    ["/trainer/inbox", ["Who needs my attention today?", "Whose membership ends this week?", "Who has not visited for 10 days?"]],
    ["/trainer/templates", ["Who has no workout plan?", "What do I need to approve?", "Who needs my attention today?"]],
  ],
};