'use client'

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

export type Lang = 'id' | 'en'

const STORAGE_KEY = 'mera_portal_lang'

interface LanguageContextValue {
    lang: Lang
    setLang: (lang: Lang) => void
    toggleLang: () => void
    tr: (idText: string, enText: string) => string
}

const LanguageContext = createContext<LanguageContextValue>({
    lang: 'en',
    setLang: () => {},
    toggleLang: () => {},
    tr: (_idText, enText) => enText,
})

export function useLanguage() {
    return useContext(LanguageContext)
}

export function LanguageToggle() {
    const { lang, setLang } = useLanguage()
    const pathname = usePathname()

    // Hide on internal admin QR print page
    if (pathname?.startsWith('/admin')) return null

    return (
        <div
            className="mera-lang-toggle"
            role="group"
            aria-label="Language switcher"
            style={{
                position: 'fixed',
                bottom: 'max(16px, env(safe-area-inset-bottom, 16px))',
                right: 16,
                zIndex: 9990,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
                padding: 3,
                borderRadius: 999,
                background: 'rgba(24, 18, 19, 0.82)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif",
            }}
        >
            <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                style={{
                    border: 'none',
                    cursor: 'pointer',
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    transition: 'all 160ms ease',
                    background: lang === 'en' ? '#622128' : 'transparent',
                    color: lang === 'en' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.65)',
                }}
            >
                EN
            </button>
            <button
                type="button"
                onClick={() => setLang('id')}
                aria-pressed={lang === 'id'}
                style={{
                    border: 'none',
                    cursor: 'pointer',
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    transition: 'all 160ms ease',
                    background: lang === 'id' ? '#622128' : 'transparent',
                    color: lang === 'id' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.65)',
                }}
            >
                ID
            </button>
        </div>
    )
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
    const [lang, setLangState] = useState<Lang>('en')

    useEffect(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY)
            if (saved === 'en' || saved === 'id') {
                setLangState(saved)
                document.documentElement.lang = saved
            }
        } catch {
            // ignore storage errors
        }
    }, [])

    const setLang = useCallback((next: Lang) => {
        setLangState(next)
        try {
            localStorage.setItem(STORAGE_KEY, next)
        } catch {
            // ignore storage errors
        }
        if (typeof document !== 'undefined') {
            document.documentElement.lang = next
        }
    }, [])

    const toggleLang = useCallback(() => {
        setLang(lang === 'id' ? 'en' : 'id')
    }, [lang, setLang])

    const tr = useCallback(
        (idText: string, enText: string) => (lang === 'en' ? enText : idText),
        [lang],
    )

    return (
        <LanguageContext.Provider value={{ lang, setLang, toggleLang, tr }}>
            {children}
            <LanguageToggle />
        </LanguageContext.Provider>
    )
}
