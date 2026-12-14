import { Link } from "react-router-dom";
import TopBar from "@/components/TopBar";


const manifestoText = [
  "superfluo è swag lo guardi un attimo e ti prende a schiaffi ma se lo osservi bene ti gasa perché è libero sono pensieri liberi pensati con le parole di un bambino",
  "dice le parolacce ad alta voce non gli interessa se non si fa anzi lo fa perche' non si deve fare",
  "è un testo senza punteggiatura non è molto comprensibile ma te lo ricordi perche' non può passare inosservato",
  "non ti giudica ma giudica quelli che giudicano perche' sono stronzi e la loro madre probabilmente è una puttana",
  "è un bambino che vede le donne in topless in spiaggia e non capisce però gli piace e tira il pallone lì vicino per guardarle",
  "beve vino rosso perche' la birra è troppo leggera ed il bianco è per l'estate però mangia le patatine e quando le finisce chiede il bis gentile alla cameriera più carina si abbuffa e poi non mangia a cena",
  "in macchina ascolta gruppi indie emergenti sfigati però conosce bennato e lo canta a memoria perche' questa vita sono solo canzonette e vaffanculo",
];

const Manifesto = () => {
  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <TopBar />
      {/* Header */}
      <header className="pt-10 pb-8 flex justify-center shrink-0">
        <Link to="/">
          <h1 className="text-3xl md:text-4xl tracking-tight font-normal text-foreground">
            superfluo
          </h1>
        </Link>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none">
        <div className="w-full max-w-4xl mx-auto px-6 py-8">
          <h2 className="text-xl md:text-2xl font-normal text-accent text-center mb-12 tracking-wide">
            manifesto
          </h2>
          <div className="space-y-8">
            {manifestoText.map((paragraph, i) => (
              <p
                key={i}
                className="text-sm md:text-base text-foreground text-center leading-relaxed tracking-wide"
              >
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </main>

      {/* Footer Nav */}
    </div>
  );
};

export default Manifesto;
