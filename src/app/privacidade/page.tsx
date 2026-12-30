import Link from "next/link"

export default function Privacy() {
  return <main className="max-w-2xl mx-auto p-6 space-y-5 leading-relaxed">
    <h1 className="text-2xl font-semibold">Privacidade e dados</h1>
    <p>O Flux Finance usa seu nome e e-mail para manter sua conta no Firebase Authentication. Metas, saldos, histórico e motivos de estorno ficam no Firestore para calcular seu progresso. Evite incluir documentos, dados de terceiros ou dados sensíveis nos campos livres.</p>
    <p>O navegador mantém sua sessão e identificadores de tentativas pendentes. Saia da conta em dispositivos compartilhados. O modo offline guarda a página de reconexão. Arquivos CSV e PDF baixados ficam sob seu controle.</p>
    <p>Usamos serviços Google para autenticação, armazenamento e proteção contra abuso. O reCAPTCHA Enterprise pode processar dados de dispositivo e rede. Consulte a <a className="underline" href="https://policies.google.com/privacy">política de privacidade</a> e os <a className="underline" href="https://policies.google.com/terms">termos do Google</a>. Pode haver processamento fora do Brasil.</p>
    <p>Somente ao pedir análise ao Gemini enviamos tendência, frequência e estado da meta. Você pode usar os relatórios locais sem pedir essa análise. O monitoramento da aplicação envia categorias de erro sem texto livre ou valores financeiros. A infraestrutura pode registrar metadados de acesso.</p>
    <p>Consulte o histórico e exporte relatórios na sua conta. Em Configurações você pode corrigir nome e e-mail ou excluir a conta e os registros ativos. Cópias de segurança podem persistir até o fim da retenção. Registros técnicos de bloqueio protegem a exclusão até a limpeza automática.</p>
    {process.env.NEXT_PUBLIC_PRIVACY_EMAIL && <p>Para pedir acesso, correção, portabilidade ou exercer outros direitos da LGPD, fale com {process.env.NEXT_PUBLIC_CONTROLLER} pelo e-mail <a className="underline" href={"mailto:" + process.env.NEXT_PUBLIC_PRIVACY_EMAIL}>{process.env.NEXT_PUBLIC_PRIVACY_EMAIL}</a>.</p>}
    <Link className="underline" href="/">Voltar</Link>
  </main>
}
