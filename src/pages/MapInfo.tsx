import { Link } from 'react-router-dom';
import TopBar from '@/components/TopBar';
export default function MapInfo({privacy=false}:{privacy?:boolean}) {
  return <div className="min-h-screen bg-background flex flex-col">
    <TopBar/>
    <header className="pt-10 pb-8 flex justify-center"><Link to="/"><h1 className="text-3xl md:text-4xl font-normal text-foreground">superfluo</h1></Link></header>
    <main className="mx-auto w-full max-w-2xl px-6 py-8">
      <h2 className="text-xl md:text-2xl font-normal text-accent text-center mb-12">{privacy?'Privacy Policy & Cookie Policy':'sizing'}</h2>
      {privacy&&<div className="space-y-8 text-sm text-foreground/60 leading-relaxed">
        <section><h3 className="text-foreground mb-3">Privacy Policy</h3><p>Testo provvisorio. Questa informativa sarà completata con i dati del titolare del trattamento, le finalità, le basi giuridiche, i tempi di conservazione e le modalità per esercitare i diritti previsti dalla normativa sulla protezione dei dati personali.</p></section>
        <section><h3 className="text-foreground mb-3">Cookie Policy</h3><p>Testo provvisorio. Questa informativa sarà completata con l’elenco dei cookie e delle tecnologie utilizzate, la loro durata e le modalità di gestione delle preferenze.</p></section>
      </div>}
    </main>
  </div>;
}
