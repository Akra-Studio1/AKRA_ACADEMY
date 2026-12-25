import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Layout } from "@/layout/Layout";
import { Home } from "@/pages/Home";
import { CoursePage, Courses } from "@/pages/Courses";
import { Login, NewPassword, Register, ResetPassword } from "@/pages/Auth";
import { NotFound } from "@/pages/NotFound";
import { RequireAuth } from "@/auth/Auth";
import Loader from "@/shared/ui/kokonut/loader";

// Кабинет и админка грузятся отдельно: гость сайта их код не скачивает.
const AppShell = lazy(() => import("@/app/AppShell")), Dashboard = lazy(() => import("@/app/Dashboard")), MyCourses = lazy(() => import("@/app/Courses")), History = lazy(() => import("@/app/History")), Settings = lazy(() => import("@/app/Settings")), Payments = lazy(() => import("@/app/Payments"));
const CourseView = lazy(() => import("@/app/Courses").then((m) => ({ default: m.CourseView }))), Buy = lazy(() => import("@/app/Payments").then((m) => ({ default: m.Buy }))), Admin = lazy(() => import("@/admin/Admin")), Lesson = lazy(() => import("@/app/lesson/Lesson")), Achievements = lazy(() => import("@/app/Achievements")), RewardsPage = lazy(() => import("@/app/RewardsPage")), Library = lazy(() => import("@/app/Library")), Mentor = lazy(() => import("@/app/Mentor"));

function ScrollTop() {
  // Якорь раздела передаётся как ?s=how: так ссылка работает и в предпросмотре с адресами через #
  const { pathname, search } = useLocation(), s = new URLSearchParams(search).get("s");
  useEffect(() => { if (s) document.getElementById(s)?.scrollIntoView({ behavior: "smooth" }); else window.scrollTo(0, 0); }, [pathname, s]);
  return null;
}
export default function App() {
  return (
    <Suspense fallback={<div className="grid min-h-dvh place-items-center"><Loader size="sm" /></div>}>
      <ScrollTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/courses/:id" element={<CoursePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/reset" element={<ResetPassword />} />
          <Route path="/new-password" element={<NewPassword />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="courses" element={<MyCourses />} />
          <Route path="courses/:slug" element={<CourseView />} />
          <Route path="lesson/:id" element={<Lesson />} />
          <Route path="buy/:slug" element={<Buy />} />
          <Route path="payments" element={<Payments />} />
          <Route path="achievements" element={<Achievements />} />
          <Route path="rewards" element={<RewardsPage />} />
          <Route path="library" element={<Library />} />
          <Route path="mentor" element={<Mentor />} />
          <Route path="history" element={<History />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Route>
        <Route path="/admin/*" element={<RequireAuth><Admin /></RequireAuth>} />
      </Routes>
    </Suspense>
  );
}
