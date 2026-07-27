import { createContext, useContext, useState } from 'react'

const SidebarContext = createContext()

export function SidebarProvider({ children }) {
  // Sidebar is open by default on desktop, closed on mobile initially maybe, but let's default to true
  const [isOpen, setIsOpen] = useState(true)

  const toggleSidebar = () => setIsOpen(prev => !prev)

  return (
    <SidebarContext.Provider value={{ isOpen, toggleSidebar, setIsOpen }}>
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar() {
  const context = useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider')
  }
  return context
}
