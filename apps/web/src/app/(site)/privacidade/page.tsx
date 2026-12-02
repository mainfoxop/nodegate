import type { Metadata } from 'next';
import { LegalPage, type Section } from '@/components/Legal';

export const metadata: Metadata = {
  title: 'Política de privacidade',
  description: 'Como o NodeGate coleta, usa e protege dados pessoais, em conformidade com a LGPD (Lei 13.709/2018).',
  alternates: { canonical: '/privacidade' },
};

const UPDATED = '6 de outubro de 2026';

const SECTIONS: Section[] = [
  {
    h: 'Quem é o controlador',
    body: (
      <p>
        Esta Política descreve como a NodeGate trata dados pessoais ao oferecer sua plataforma de acesso remoto e gestão de
        dispositivos, em conformidade com a <strong>Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018)</strong>. Para
        os dados tratados por meio do Serviço, a NodeGate atua como controladora em relação à sua conta e, em geral, como
        operadora quando você gerencia dispositivos e dados de terceiros. Contato:{' '}
        <a href="mailto:contato@nodegate.com.br">contato@nodegate.com.br</a>.
      </p>
    ),
  },
  {
    h: 'Dados que coletamos',
    body: (
      <>
        <ul>
          <li><strong>Cadastro:</strong> nome, e-mail, empresa e senha (armazenada de forma criptografada).</li>
          <li><strong>Uso do painel:</strong> registros de acesso, endereço IP, data/hora e ações realizadas (auditoria).</li>
          <li><strong>Dispositivos vinculados:</strong> nome, modelo, sistema, versão, rede, telemetria (bateria, armazenamento, status) e miniaturas de tela para a gestão da frota.</li>
          <li><strong>Sessões de acesso remoto:</strong> metadados da sessão (quem acessou, quando, duração). O vídeo da tela é transmitido em tempo real e não é gravado por nós; eventuais gravações são feitas localmente por você.</li>
          <li><strong>Pagamento:</strong> processado por provedores especializados; não armazenamos os dados completos do cartão.</li>
        </ul>
      </>
    ),
  },
  {
    h: 'Para que usamos os dados',
    body: (
      <ul>
        <li>fornecer, operar e manter o Serviço e o acesso remoto;</li>
        <li>autenticar você, proteger a conta e prevenir fraudes e abusos;</li>
        <li>registrar ações para auditoria e segurança;</li>
        <li>oferecer suporte e comunicar avisos importantes;</li>
        <li>cobrar assinaturas e cumprir obrigações legais.</li>
      </ul>
    ),
  },
  {
    h: 'Bases legais',
    body: (
      <p>
        Tratamos dados com fundamento na <strong>execução de contrato</strong> (prestação do Serviço), no{' '}
        <strong>legítimo interesse</strong> (segurança, prevenção a fraudes e melhoria do produto), no{' '}
        <strong>cumprimento de obrigação legal</strong> e, quando aplicável, no <strong>consentimento</strong>, que pode ser
        revogado a qualquer momento.
      </p>
    ),
  },
  {
    h: 'Compartilhamento',
    body: (
      <>
        <p>Não vendemos dados pessoais. Compartilhamos apenas o necessário com:</p>
        <ul>
          <li><strong>provedores de infraestrutura</strong> (hospedagem e rede) que operam nossos servidores;</li>
          <li><strong>provedores de pagamento</strong>, para processar assinaturas;</li>
          <li><strong>plataforma de atendimento (Unera)</strong>, que opera o nosso chat e o nosso WhatsApp: recebe as mensagens, o nome e o contato que você informa nessas conversas e, no painel, o e-mail da sua conta para identificar quem pede ajuda;</li>
          <li><strong>Google (Google Ads)</strong>, somente se você aceitar os cookies de medição, para saber se um anúncio nosso gerou um cadastro;</li>
          <li><strong>autoridades</strong>, quando exigido por lei ou ordem judicial.</li>
        </ul>
        <p>Esses parceiros tratam os dados conforme nossas instruções e com as devidas salvaguardas.</p>
      </>
    ),
  },
  {
    h: 'Transferência internacional',
    body: (
      <p>
        Parte da nossa infraestrutura pode estar localizada fora do Brasil. Nesses casos, adotamos salvaguardas adequadas para
        garantir que o tratamento observe o nível de proteção exigido pela LGPD.
      </p>
    ),
  },
  {
    h: 'Segurança',
    body: (
      <p>
        Adotamos medidas técnicas e organizacionais para proteger os dados: conexões criptografadas (TLS), senhas
        armazenadas com hash, tickets de sessão assinados e de curta duração, autenticação em duas etapas e controles de
        acesso por perfil. Nenhum sistema é 100% imune, mas trabalhamos continuamente para reduzir riscos.
      </p>
    ),
  },
  {
    h: 'Retenção',
    body: (
      <p>
        Mantemos os dados pelo tempo necessário às finalidades descritas e ao cumprimento de obrigações legais. Encerrada a
        conta, excluímos ou anonimizamos os dados que não precisarmos reter por lei.
      </p>
    ),
  },
  {
    h: 'Seus direitos',
    body: (
      <>
        <p>Como titular, você pode, a qualquer momento, solicitar:</p>
        <ul>
          <li>confirmação da existência de tratamento e acesso aos seus dados;</li>
          <li>correção de dados incompletos ou desatualizados;</li>
          <li>anonimização, bloqueio ou eliminação de dados desnecessários;</li>
          <li>portabilidade e informação sobre compartilhamentos;</li>
          <li>revogação do consentimento.</li>
        </ul>
        <p>Para exercer seus direitos, escreva para <a href="mailto:contato@nodegate.com.br">contato@nodegate.com.br</a>.</p>
      </>
    ),
  },
  {
    h: 'Cookies',
    body: (
      <p>
        Usamos cookies essenciais para o funcionamento do painel (como manter você conectado) e, só com o seu consentimento,
        cookies do Google para medir os resultados dos nossos anúncios. Saiba mais na nossa{' '}
        <a href="/cookies">Política de cookies</a>.
      </p>
    ),
  },
  {
    h: 'Alterações desta Política',
    body: (
      <p>
        Podemos atualizar esta Política periodicamente. Avisaremos sobre mudanças relevantes e indicaremos sempre a data da
        última atualização no topo da página.
      </p>
    ),
  },
];

export default function PrivacidadePage() {
  return (
    <LegalPage
      title="Política de privacidade"
      updated={UPDATED}
      intro={<p>Sua privacidade é levada a sério. Aqui explicamos, de forma clara, quais dados tratamos e por quê — em conformidade com a LGPD.</p>}
      sections={SECTIONS}
    />
  );
}
