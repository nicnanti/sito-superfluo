import { useState, useEffect } from "react";

const VERSES = [
  { verse: "Giovanni 3:16", text: "Dio ha tanto amato il mondo da dare il suo Figlio unigenito, perché chiunque crede in lui non perisca, ma abbia la vita eterna." },
  { verse: "Giovanni 1:1", text: "In principio era il Verbo, e il Verbo era presso Dio, e il Verbo era Dio." },
  { verse: "Giovanni 14:6", text: "Gesù gli disse: «Io sono la via, la verità e la vita. Nessuno viene al Padre se non per mezzo di me.»" },
  { verse: "Matteo 28:19", text: "Andate dunque e fate discepoli tutti i popoli, battezzandoli nel nome del Padre e del Figlio e dello Spirito Santo." },
  { verse: "Romani 3:23", text: "Tutti hanno peccato e sono privi della gloria di Dio." },
  { verse: "Efesini 2:8", text: "Per grazia infatti siete salvati mediante la fede; e ciò non viene da voi, è dono di Dio." },
  { verse: "Genesi 1:1", text: "In principio Dio creò il cielo e la terra." },
  { verse: "Atti 1:8", text: "Ma riceverete la forza dallo Spirito Santo che scenderà su di voi, e di me sarete testimoni a Gerusalemme, in tutta la Giudea e la Samaria e fino ai confini della terra." },
  { verse: "2 Timoteo 3:16", text: "Tutta la Scrittura è ispirata da Dio e utile per insegnare, convincere, correggere e formare alla giustizia." },
  { verse: "Romani 10:9", text: "Se con la tua bocca proclamerai: «Gesù è il Signore!», e con il tuo cuore crederai che Dio lo ha risuscitato dai morti, sarai salvo." },
  { verse: "Romani 6:23", text: "Il salario del peccato è la morte; ma il dono di Dio è la vita eterna in Cristo Gesù nostro Signore." },
  { verse: "Atti 2:38", text: "Pietro rispose: «Convertitevi e ciascuno di voi si faccia battezzare nel nome di Gesù Cristo, per il perdono dei vostri peccati, e riceverete il dono dello Spirito Santo.»" },
  { verse: "Giovanni 1:12", text: "A quanti però lo hanno accolto ha dato potere di diventare figli di Dio: a quelli che credono nel suo nome." },
  { verse: "Romani 8:28", text: "Del resto, noi sappiamo che tutto concorre al bene, per quelli che amano Dio, per coloro che sono stati chiamati secondo il suo disegno." },
  { verse: "Giovanni 1:9", text: "Veniva nel mondo la luce vera, quella che illumina ogni uomo." },
  { verse: "Genesi 1:26", text: "Dio disse: «Facciamo l'uomo a nostra immagine, secondo la nostra somiglianza.»" },
  { verse: "Romani 12:1", text: "Vi esorto dunque, fratelli, per la misericordia di Dio, a offrire i vostri corpi come sacrificio vivente, santo e gradito a Dio; è questo il vostro culto spirituale." },
  { verse: "Romani 5:8", text: "Ma Dio dimostra il suo amore verso di noi nel fatto che, mentre eravamo ancora peccatori, Cristo è morto per noi." },
  { verse: "Matteo 28:18", text: "Gesù si avvicinò e disse loro: «A me è stato dato ogni potere in cielo e sulla terra.»" },
  { verse: "Giovanni 3:3", text: "Gesù gli rispose: «In verità, in verità io ti dico, se uno non nasce dall'alto, non può vedere il regno di Dio.»" },
  { verse: "Marco 16:15", text: "Disse loro: «Andate in tutto il mondo e proclamate il Vangelo a ogni creatura.»" },
  { verse: "Giovanni 10:10", text: "Il ladro non viene se non per rubare, uccidere e distruggere; io sono venuto perché abbiano la vita e l'abbiano in abbondanza." },
  { verse: "Giovanni 1:14", text: "E il Verbo si fece carne e venne ad abitare in mezzo a noi; e noi abbiamo contemplato la sua gloria, gloria come del Figlio unigenito che viene dal Padre, pieno di grazia e di verità." },
  { verse: "Atti 4:12", text: "In nessun altro c'è salvezza; non vi è infatti, sotto il cielo, altro nome dato agli uomini, nel quale è stabilito che noi siamo salvati." },
  { verse: "Atti 2:42", text: "Erano perseveranti nell'insegnamento degli apostoli e nella comunione, nello spezzare il pane e nelle preghiere." },
];

const ROTATION_INTERVAL = 15 * 60 * 1000; // 15 minutes

const VersesWidget = () => {
  const [index, setIndex] = useState(() => Math.floor(Date.now() / ROTATION_INTERVAL) % VERSES.length);
  const [fade, setFade] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setIndex((prev) => (prev + 1) % VERSES.length);
        setFade(true);
      }, 400);
    }, ROTATION_INTERVAL);
    return () => clearInterval(interval);
  }, []);

  const current = VERSES[index];

  return (
    <div className="flex flex-col justify-between h-full p-5">
      <p className="text-xs tracking-widest uppercase text-center text-foreground">
        parola di dio
      </p>
      <div
        className="flex-1 flex flex-col justify-center transition-opacity duration-400"
        style={{ opacity: fade ? 1 : 0 }}
      >
        <blockquote className="text-accent italic text-sm md:text-base leading-relaxed">
          "{current.text}"
        </blockquote>
      </div>
      <p
        className="text-foreground/60 text-[10px] tracking-widest uppercase text-center transition-opacity duration-400"
        style={{ opacity: fade ? 1 : 0 }}
      >
        {current.verse}
      </p>
    </div>
  );
};

export default VersesWidget;
