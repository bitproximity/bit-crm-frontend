// Título de página unificado: ficha con el ícono de la sección + título.
// Mismo lenguaje visual en todos los módulos (antes cada pantalla tenía el suyo).
export default function PageTitle({ icon: Icon, children }) {
  return (
    <h1 className="font-headline text-2xl font-semibold tracking-tight flex items-center gap-3">
      {Icon && (
        <span aria-hidden="true" className="w-9 h-9 rounded-xl bg-brand-panel border border-white/10 text-brand-ice flex items-center justify-center flex-shrink-0">
          <Icon size={18} />
        </span>
      )}
      {children}
    </h1>
  );
}
