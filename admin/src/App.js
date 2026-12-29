import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import PrivateRoute from './components/common/PrivateRoute';
import SuperadminRoute from './components/common/SuperadminRoute';
import AdminLayout from './components/layout/AdminLayout';
import './index.css';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const AdminTeamPage = lazy(() => import('./pages/AdminTeamPage'));
const SiteNoticePage = lazy(() => import('./pages/SiteNoticePage'));
const SupportInboxPage = lazy(() => import('./pages/SupportInboxPage'));
const SupportTicketPage = lazy(() => import('./pages/SupportTicketPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const OrganizationsPage = lazy(() => import('./pages/OrganizationsPage'));
const OrganizationDetailPage = lazy(() => import('./pages/OrganizationDetailPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const UserDetailPage = lazy(() => import('./pages/UserDetailPage'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const RevenuePage = lazy(() => import('./pages/RevenuePage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage'));
const BlogDashboardPage = lazy(() => import('./pages/blog/BlogDashboardPage'));
const BlogPostsPage = lazy(() => import('./pages/blog/BlogPostsPage'));
const BlogPostEditorPage = lazy(() => import('./pages/blog/BlogPostEditorPage'));
const BlogTermsPage = lazy(() => import('./pages/blog/BlogTermsPage'));
const BlogMediaPage = lazy(() => import('./pages/blog/BlogMediaPage'));
const SitePagesPage = lazy(() => import('./pages/site/SitePagesPage'));
const SitePageEditorPage = lazy(() => import('./pages/site/SitePageEditorPage'));
const EmailsPage = lazy(() => import('./pages/site/EmailsPage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-screen bg-gray-50 animate-fade-in">
      <div className="w-8 h-8 border-2 border-gray-200 border-t-blue-600 rounded-full animate-spin" />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
            <Route element={<PrivateRoute />}>
              <Route element={<AdminLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/organizations" element={<OrganizationsPage />} />
                <Route path="/organizations/:id" element={<OrganizationDetailPage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/users/:id" element={<UserDetailPage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route element={<SuperadminRoute />}>
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/revenue" element={<RevenuePage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/audit" element={<AuditLogPage />} />
                  <Route path="/admins" element={<AdminTeamPage />} />
                  <Route path="/notice" element={<SiteNoticePage />} />
                </Route>
                <Route path="/account" element={<AccountPage />} />
                <Route path="/support" element={<SupportInboxPage />} />
                <Route path="/support/:ticketId" element={<SupportTicketPage />} />
                <Route path="/blog" element={<BlogDashboardPage />} />
                <Route path="/blog/posts" element={<BlogPostsPage />} />
                <Route path="/blog/posts/new" element={<BlogPostEditorPage />} />
                <Route path="/blog/posts/:postId" element={<BlogPostEditorPage />} />
                <Route path="/blog/categories" element={<BlogTermsPage kind="categories" />} />
                <Route path="/blog/tags" element={<BlogTermsPage kind="tags" />} />
                <Route path="/blog/authors" element={<BlogTermsPage kind="authors" />} />
                <Route path="/blog/media" element={<BlogMediaPage />} />
                <Route path="/site-pages" element={<SitePagesPage />} />
                <Route path="/site-pages/:pageKey" element={<SitePageEditorPage />} />
                <Route path="/emails" element={<EmailsPage />} />
                <Route path="/emails/:pageKey" element={<SitePageEditorPage kind="emails" />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
