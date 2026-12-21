import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import { Layout } from "@/layout/Layout";
import { Home } from "@/pages/Home";
import { CoursePage, Courses } from "@/pages/Courses";
import { Auth } from "@/pages/Auth";
import { NotFound } from "@/pages/NotFound";

function ScrollTop() {
  // Якорь раздела передаётся как ?s=how (адрес страницы уже в hash из-за HashRouter)
  const { pathname, search } = useLocation(), s = new URLSearchParams(search).get("s");
  useEffect(() => { if (s) document.getElementById(s)?.scrollIntoView({ behavior: "smooth" }); else window.scrollTo(0, 0); }, [pathname, s]);
  return null;
}
export default function App() {
  return (
    <Layout>
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/courses/:id" element={<CoursePage />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/register" element={<Auth mode="register" />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
