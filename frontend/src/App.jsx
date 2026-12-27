import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import LanguagesPage from './pages/Languages'
import DictionaryPage from './pages/Dictionary'
import SearchPage from './pages/Search'
import Compare from './pages/Compare'
import Practise from './pages/Practise'
import Saved from './pages/Saved'
import About from './pages/About'
import { Login, Register } from './pages/Auth'
import Profile from './pages/Profile'
import Workspace from './pages/Workspace'
import NotFound from './pages/NotFound'
import { ReviewQueue, ReviewWord } from './pages/Reviewer'
import EditorLayout from './pages/editorial/EditorLayout'
import EditorList from './pages/editorial/EditorList'
import EditorWord from './pages/editorial/Word'
import EditorApplications from './pages/editorial/Applications'
import EditorArchive from './pages/editorial/ArchiveList'
import AdminLayout from './pages/admin/AdminLayout'
import AdminOverview from './pages/admin/Overview'
import AdminUsers from './pages/admin/Users'
import AdminApplications from './pages/admin/Applications'
import AdminSubmissions from './pages/admin/Submissions'
import AdminRequests from './pages/admin/Requests'
import AdminEntries from './pages/admin/Entries'
import AdminEntryEdit from './pages/admin/EntryEdit'
import AdminLanguages from './pages/admin/LanguagesAdmin'
import AdminArchive from './pages/admin/Archive'
import AdminExport from './pages/admin/Export'
import AdminRoles from './pages/admin/Roles'

export default function App() {
  return (
    <Routes>
      {/* The admin has its own frame and menu, separate from the public website. */}
      <Route element={<ProtectedRoute require="admin" />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="applications" element={<AdminApplications />} />
          <Route path="submissions" element={<AdminSubmissions />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="entries" element={<AdminEntries />} />
          <Route path="entries/new" element={<AdminEntryEdit key="new" />} />
          <Route path="entries/:id" element={<AdminEntryEdit key="edit" />} />
          <Route path="languages" element={<AdminLanguages />} />
          <Route path="archive" element={<AdminArchive />} />
          <Route path="roles" element={<AdminRoles />} />
          <Route path="export" element={<AdminExport />} />
        </Route>
      </Route>

      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="languages" element={<LanguagesPage />} />
        <Route path="dictionary/:dialect" element={<DictionaryPage />} />
        <Route path="dictionary/:dialect/:slug" element={<DictionaryPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="compare" element={<Compare />} />
        <Route path="practise" element={<Practise />} />
        <Route path="saved" element={<Saved />} />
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

        <Route element={<ProtectedRoute require="reviewer" />}>
          <Route path="review" element={<ReviewQueue />} />
          <Route path="review/:id" element={<ReviewWord />} />
        </Route>

        <Route element={<ProtectedRoute require="editor" />}>
          <Route path="editorial" element={<EditorLayout />}>
            <Route index element={<EditorList endpoint="/editorial/editor/for-review/" emptyTitle="Nothing to review right now" emptyText="Words appear here once two reviewers have accepted them." />} />
            <Route path="final" element={<EditorList endpoint="/editorial/editor/for-final/" showPendingTab={false} voteWord="editors" emptyTitle="Nothing waiting for final approval" emptyText="Words appear here after two editors have approved them." />} />
            <Route path="applications" element={<EditorApplications />} />
            <Route path="archive" element={<EditorArchive />} />
            <Route path="words/:id" element={<EditorWord />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
