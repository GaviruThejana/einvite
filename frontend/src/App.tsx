import { lazy, Suspense } from 'react';
import { MotionConfig } from 'framer-motion';
import { Route, Routes } from 'react-router-dom';
import { Protected } from './auth';

const Login = lazy(() => import('./pages/Login'));
const Workspace = lazy(() => import('./pages/workspace/Workspace'));
const PublicInvitation = lazy(() => import('./pages/PublicInvitation'));
const PublicTemplateStudio = lazy(() => import('./pages/PublicTemplateStudio'));

function RouteFallback() {
  return <div className="grid min-h-screen place-items-center bg-[#f8f9f5] text-sm text-[#65715e]" role="status">Gathering your workspace…</div>;
}

export default function App() {
  return <MotionConfig reducedMotion="user"><Suspense fallback={<RouteFallback />}><Routes>
    <Route path="/" element={<PublicTemplateStudio />} />
    <Route path="/login" element={<Login />} />
    <Route path="/templates" element={<PublicTemplateStudio />} />
    <Route path="/customize/:templateId" element={<PublicTemplateStudio />} />
    <Route path="/admin" element={<Protected role="ADMIN"><Workspace /></Protected>} />
    <Route path="/dashboard" element={<Protected role="CUSTOMER"><Workspace /></Protected>} />
    <Route path="/invite/:slug" element={<PublicInvitation />} />
    <Route path="*" element={<Login />} />
  </Routes></Suspense></MotionConfig>;
}
