const QuoteWidget = () => {
  return (
    <div className="flex flex-col justify-between h-full p-6">
      <div />
      <blockquote className="text-accent italic text-xl md:text-2xl leading-relaxed">
        "Il primo sarà l'ultimo e l'ultimo sarà il primo."
      </blockquote>
      <p className="text-foreground text-xs tracking-wide">Vangelo di Marco 10:31</p>
    </div>
  );
};

export default QuoteWidget;
