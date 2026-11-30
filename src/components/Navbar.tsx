import { BookOpenCheck, Landmark, ShieldAlert } from 'lucide-react';

export type AppRoute = 'page-1' | 'page-2';

interface NavbarProps {
  currentRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
}

export function Navbar({ currentRoute, onSelectRoute }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-light-surface-container-lowest border-b border-light-outline-variant">
      <div className="max-w-[1400px] mx-auto px-gutter-md sm:px-gutter-lg py-2.5 min-h-16 flex flex-wrap items-center justify-between gap-gutter-sm">
        {/* Brand & Practice Badge */}
        <div className="flex items-center gap-gutter-sm shrink-0">
          <div className="w-9 h-9 rounded bg-light-primary-container text-light-on-primary flex items-center justify-center shadow-sm">
            <Landmark className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-gutter-sm">
            <span className="font-headline text-title-md text-light-on-surface tracking-tight">
              GCC FSI Academy
            </span>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant">
              <span className="font-label text-label-sm">LATAM Banking Practice</span>
            </span>
          </div>
        </div>

        {/* Stateful Page Router Navigation */}
        <nav
          aria-label="Primary application pages"
          className="w-full md:w-auto flex items-center justify-center gap-gutter-xs bg-light-surface-container-low p-gutter-xs rounded border border-light-outline-variant"
        >
          <button
            type="button"
            id="nav-page-1"
            aria-current={currentRoute === 'page-1' ? 'page' : undefined}
            onClick={() => onSelectRoute('page-1')}
            className={`flex-1 md:flex-initial inline-flex items-center justify-center gap-gutter-xs px-3 py-1.5 rounded-sm transition-colors duration-state-change ease-state-change ${
              currentRoute === 'page-1'
                ? 'bg-light-surface-container-lowest text-royal-blue shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <BookOpenCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md">Page 1: SFN Knowledge Engine</span>
          </button>

          <button
            type="button"
            id="nav-page-2"
            aria-current={currentRoute === 'page-2' ? 'page' : undefined}
            onClick={() => onSelectRoute('page-2')}
            className={`flex-1 md:flex-initial inline-flex items-center justify-center gap-gutter-xs px-3 py-1.5 rounded-sm transition-colors duration-state-change ease-state-change ${
              currentRoute === 'page-2'
                ? 'bg-light-surface-container-lowest text-royal-blue shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md">Page 2: Client Defense Simulator</span>
          </button>
        </nav>

        {/* Profile Tag */}
        <div className="hidden lg:flex items-center gap-gutter-sm shrink-0">
          <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center">
            <span className="font-label text-label-sm">AD</span>
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-md text-light-on-surface">
              Ana Diegues | Consulting Account Lead
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
