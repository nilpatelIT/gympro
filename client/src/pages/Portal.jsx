import { useAuth } from "../context/AuthContext";

// Placeholder for trainer and member portals (built in a later step).
export default function Portal() {
  const { user, profile } = useAuth();
  const what =
    user.role === "trainer"
      ? "Your assigned members, workout plans and diet plans will appear here."
      : "Your membership, attendance, workout plan and progress will appear here.";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Welcome, {profile?.name || user.email}</h1>
          <p>{what}</p>
        </div>
      </div>
      <div className="panel">
        <p className="empty">This portal is being built. Sign in as the gym owner to manage members, trainers and plans.</p>
      </div>
    </>
  );
}
