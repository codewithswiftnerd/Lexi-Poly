import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import LanguagesPage from './pages/Languages'
import DictionaryPage from './pages/Dictionary'
import SearchPage from './pages/Search'
import About from './pages/About'
import { Login, Register } from './pages/Auth'
import Profile from './pages/Profile'
import Workspace from './pages/Workspace'
import NotFound from './pages/NotFound'
import AdminLayout from './pages/admin/AdminLayout'
import AdminOverview from './pages/admin/Overview'
import AdminUsers from './pages/admin/Users'
import AdminApplications from './pages/admin/Applications'
import AdminSubmissions from './pages/admin/Submissions'
import AdminEntries from './pages/admin/Entries'
import AdminEntryEdit from './pages/admin/EntryEdit'
import AdminLanguages from './pages/admin/LanguagesAdmin'
import AdminArchive from './pages/admin/Archive'
import AdminExport from './pages/admin/Export'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="languages" element={<LanguagesPage />} />
        <Route path="dictionary/:dialect" element={<DictionaryPage />} />
        <Route path="dictionary/:dialect/:slug" element={<DictionaryPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="about" element={<About />} />
        <Route path="contribute" element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />

        <Route element={<ProtectedRoute />}>
          <Route path="profile" element={<Profile />} />
        </Route>

        <Route element={<ProtectedRoute require="contributor" />}>
          <Route path="workspace" element={<Workspace />} />
          <Route path="workspace/new" element={<Workspace />} />
          <Route path="workspace/:id" element={<Workspace />} />
        </Route>

        <Route element={<ProtectedRoute require="admin" />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="applications" element={<AdminApplications />} />
            <Route path="submissions" element={<AdminSubmissions />} />
            <Route path="entries" element={<AdminEntries />} />
            <Route path="entries/new" element={<AdminEntryEdit />} />
            <Route path="entries/:id" element={<AdminEntryEdit />} />
            <Route path="languages" element={<AdminLanguages />} />
            <Route path="archive" element={<AdminArchive />} />
            <Route path="export" element={<AdminExport />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
