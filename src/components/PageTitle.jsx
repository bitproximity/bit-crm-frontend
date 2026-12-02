// Título de página unificado: ficha con el ícono de la sección + título.
// Mismo lenguaje visual en todos los módulos (antes cada pantalla tenía el suyo).
export default function PageTitle({ icon: Icon, children }) {
  return (
    <h1 className="font-headline text-2xl font-semibold flex items-center gap-3">
      {Icon && (
        <span aria-hidden="true" className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-violet to-brand-magenta flex items-center justify-center shadow-lg shadow-brand-violet/30 flex-shrink-0">
          <Icon size={18} />
        </span>
      )}
      {children}
    </h1>
  );
}
