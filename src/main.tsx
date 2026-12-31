import {Component, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// An unavailable or lost GPU context must not leave a black, unexplained page.
class SpaceTestBoundary extends Component<{children: ReactNode}, {error: Error | null}> {
  state: {error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) { return {error}; }

  render() {
    if (!this.state.error) return this.props.children;
    const graphicsUnavailable = /webgl|graphics context|gpu/i.test(this.state.error.message);
    return (
      <main role="alert" className="min-h-screen bg-[#050812] text-slate-100 grid place-items-center p-6">
        <section className="w-full max-w-lg rounded-2xl border border-cyan-300/20 bg-slate-950 p-8 shadow-xl">
          <p className="text-xs uppercase tracking-widest text-cyan-300">SpaceTest · Sistema Solar 3D</p>
          <h1 className="mt-4 text-2xl font-semibold">{graphicsUnavailable ? 'WebGL 2 indisponível' : 'A simulação não iniciou'}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            {graphicsUnavailable
              ? 'Este navegador não conseguiu inicializar a renderização 3D. Ative a aceleração de hardware nas configurações do navegador ou tente outro navegador compatível com WebGL 2.'
              : 'Houve um erro ao iniciar a cena. Recarregue a página para tentar novamente.'}
          </p>
          <button className="mt-6 rounded-lg bg-cyan-300 px-5 py-2 text-sm font-semibold text-slate-950" onClick={() => window.location.reload()}>Tentar novamente</button>
        </section>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(<SpaceTestBoundary><App /></SpaceTestBoundary>);
