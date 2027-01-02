import { createContext, useContext, useEffect, useState } from 'react'

const HeaderContext = createContext({ title: '', setTitle: () => {} })

export function HeaderProvider({ children }) {
  const [title, setTitle] = useState('')
  return <HeaderContext.Provider value={{ title, setTitle }}>{children}</HeaderContext.Provider>
}

export function useHeader() { return useContext(HeaderContext) }

/** Show a page-specific title (e.g. the dialect name) next to the menu button. */
export function useHeaderTitle(title) {
  const { setTitle } = useHeader()
  useEffect(() => {
    setTitle(title || '')
    return () => setTitle('')
  }, [title, setTitle])
}
