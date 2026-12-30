"use client"

export default function DashboardError({ reset }: { reset: () => void }) {
  return <section role="alert" className="p-6 space-y-4">
    <h1 className="font-semibold">Não foi possível mostrar esta página.</h1>
    <p>Confira a conexão. Se estava salvando, consulte o histórico antes de repetir a operação.</p>
    <button onClick={reset} className="text-primary">Tentar novamente</button>
  </section>
}
