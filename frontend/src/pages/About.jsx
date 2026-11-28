import { Link } from 'react-router-dom'
import { BookOpen, Mic, ShieldCheck, Users } from 'lucide-react'
import { PageHeader } from '../components/ui/misc'

const STEPS = [
  { icon: Users, title: 'Community contributors', text: 'Speakers apply to contribute to their own dialect. Younger relatives can assist elders with typing and recording.' },
  { icon: Mic, title: 'Words, sentences and sound', text: 'Each entry records the word, its meaning in Malay and English, an example sentence, images and the speaker\'s own pronunciation.' },
  { icon: ShieldCheck, title: 'Checked before publication', text: 'Submissions are reviewed by administrators, who add IPA and part of speech before an entry is published.' },
  { icon: BookOpen, title: 'A dictionary for everyone', text: 'Published entries are free to browse online and can be compiled into printable dictionaries for each dialect.' },
]

export default function About() {
  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader
        kicker="About us"
        title="Documenting languages with the people who speak them"
        subtitle="Lexi-Poly is a community-driven platform for documenting, preserving and exploring indigenous languages and dialects through a structured digital dictionary. Our first focus is the Bidayuh community of Sarawak, Malaysia."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-6">
            <Icon className="h-6 w-6 text-forest-600" />
            <h2 className="mt-4 text-lg font-semibold">{title}</h2>
            <p className="mt-1.5 leading-relaxed text-ink-soft">{text}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 rounded-2xl bg-forest-700 px-6 py-10 text-center text-white sm:px-12">
        <h2 className="font-serif text-2xl font-semibold text-white">Speak a Bidayuh dialect?</h2>
        <p className="mx-auto mt-2 max-w-xl text-forest-100">Help keep your language alive for future generations by adding the words you know.</p>
        <Link to="/contribute" className="mt-6 inline-flex h-11 items-center rounded-lg bg-white px-5 font-medium text-forest-700 hover:bg-paper">Become a contributor</Link>
      </div>
    </div>
  )
}
