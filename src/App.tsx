import { useState } from 'react';
import { DefenseSimulator } from './components/DefenseSimulator.tsx';
import { KnowledgeEngine } from './components/KnowledgeEngine.tsx';
import { Navbar, type AppRoute } from './components/Navbar.tsx';

export function App() {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>('page-1');

  return (
    <div id="app-root" className="min-h-screen flex flex-col">
      <Navbar currentRoute={currentRoute} onSelectRoute={setCurrentRoute} />
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg">
        {currentRoute === 'page-1' ? <KnowledgeEngine /> : <DefenseSimulator />}
      </main>
    </div>
  );
}
