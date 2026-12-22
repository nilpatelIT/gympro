import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth, homePath } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/admin/Dashboard";
import Members from "./pages/admin/Members";
import Trainers from "./pages/admin/Trainers";
import Plans from "./pages/admin/Plans";
import MemberHome from "./pages/member/MemberHome";
import MemberProfile from "./pages/member/MemberProfile";
import AttendanceImport from "./pages/admin/AttendanceImport";
import Payments from "./pages/admin/Payments";
import ChurnRisk from "./pages/admin/ChurnRisk";
import TrainerMembers from "./pages/trainer/TrainerMembers";
import TrainerMemberDetail from "./pages/trainer/TrainerMemberDetail";
import MyWorkout from "./pages/member/MyWorkout";
import CrowdForecast from "./pages/admin/CrowdForecast";
import GymCrowd from "./pages/member/GymCrowd";
import MemberSegments from "./pages/admin/MemberSegments";
import Enquiries from "./pages/admin/Enquiries";
import MyAttendance from "./pages/member/MyAttendance";
import MyInsights from "./pages/member/MyInsights";
import AiSuggestions from "./pages/trainer/AiSuggestions";
import Expenses from "./pages/admin/Expenses";
import Finance from "./pages/admin/Finance";
import Reports from "./pages/admin/Reports";
import MyCoach from "./pages/member/MyCoach";
import MealPlans from "./pages/trainer/MealPlans";
import MyMeals from "./pages/member/MyMeals";
import AskGym from "./pages/admin/AskGym";
import MemberAssistant from "./pages/member/MemberAssistant";
import TrainerHome from "./pages/trainer/TrainerHome";
import MyProgress from "./pages/member/MyProgress";
import TrainerInbox from "./pages/trainer/TrainerInbox";
import Landing from "./pages/Landing";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Announcements from "./pages/admin/Announcements";
import ExerciseList from "./pages/exercises/ExerciseList";
import ExerciseDetail from "./pages/exercises/ExerciseDetail";
import TrainerTemplates from "./pages/trainer/TrainerTemplates"
import ModelLab from "./pages/admin/ModelLab";
import MealPhoto from "./pages/member/MealPhoto";


function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="splash">Loading…</div>;
  return user ? <Navigate to={homePath(user.role)} replace /> : <Landing />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={["admin"]}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="members" element={<Members />} />
        <Route path="trainers" element={<Trainers />} />
        <Route path="plans" element={<Plans />} />
        <Route path="attendance" element={<AttendanceImport />} />
        <Route path="payments" element={<Payments />} />
        <Route path="churn" element={<ChurnRisk />} />
        <Route path="peak-hours" element={<CrowdForecast />} />
        <Route path="enquiries" element={<Enquiries />} />
        <Route path="segments" element={<MemberSegments />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="finance" element={<Finance />} />
        <Route path="reports" element={<Reports />} />
        <Route path="assistant" element={<AskGym />} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="model-lab" element={<ModelLab />} />
      </Route>

      <Route
        path="/trainer"
        element={
          <ProtectedRoute roles={["trainer"]}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<TrainerHome />} />
        <Route path="members" element={<TrainerMembers />} />
        <Route path="members/:id" element={<TrainerMemberDetail />} />
        <Route path="suggestions" element={<AiSuggestions />} />
        <Route path="meal-plans" element={<MealPlans />} />
        <Route path="inbox" element={<TrainerInbox />} />
        <Route path="exercises" element={<ExerciseList />} />
        <Route path="exercises/:slug" element={<ExerciseDetail />} />
        <Route path="templates" element={<TrainerTemplates />} />
      </Route>

      <Route
        path="/member"
        element={
          <ProtectedRoute roles={["member"]}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<MemberHome />} />
        <Route path="workout" element={<MyWorkout />} />
        <Route path="crowd" element={<GymCrowd />} />
        <Route path="meals" element={<MyMeals />} />
        <Route path="meal-photo" element={<MealPhoto />} />   
        <Route path="profile" element={<MemberProfile />} />
        <Route path="attendance" element={<MyAttendance />} />
        <Route path="insights" element={<MyInsights />} />
        <Route path="coach" element={<MyCoach />} />
        <Route path="assistant" element={<MemberAssistant />} />
        <Route path="progress" element={<MyProgress />} />
        <Route path="exercises" element={<ExerciseList />} />
        <Route path="exercises/:slug" element={<ExerciseDetail />} />
        
      </Route>

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}