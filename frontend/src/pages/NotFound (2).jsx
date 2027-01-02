import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui/misc'

export default function NotFound() {
  return (
    <div className="container-page py-16">
      <EmptyState icon={Compass} title="Page not found" action={<Link to="/" className="font-medium text-forest-700 hover:underline">Go to the homepage</Link>}>
        The page you were looking for does not exist or has moved.
      </EmptyState>
    </div>
  )
}
