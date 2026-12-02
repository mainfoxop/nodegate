import type { Metadata } from 'next';
import { LegalPage, type Section } from '@/components/Legal';

export const metadata: Metadata = {
  title: 'Termos de uso',
  description: 'Termos e condições de uso do NodeGate, a plataforma de acesso remoto e gestão de dispositivos.',
  alternates: { canonical: '/termos' },
};

const UPDATED = '5 de outubro de 2026';

const SECTIONS: Section[] = [
  {
    h: 'Aceitação dos termos',
    body: (
      <p>
        Estes Termos de Uso (&quot;Termos&quot;) regem o acesso e o uso do NodeGate (&quot;Serviço&quot;, &quot;Plataforma&quot;),
        oferecido pela NodeGate (&quot;NodeGate&quot;, &quot;nós&quot;). Ao criar uma conta, instalar nossos aplicativos ou
        utilizar o Serviço, você declara que leu, entendeu e concorda com estes Termos. Se você utiliza o Serviço em nome de
        uma empresa, declara ter poderes para vinculá-la.
      </p>
    ),
  },
  {
    h: 'O que é o NodeGate',
    body: (
      <>
        <p>
          O NodeGate é uma plataforma de <strong>acesso remoto e gestão de dispositivos</strong> (TVs, TV Boxes, celulares,
          tablets e computadores). Por meio de um agente instalado no aparelho e de um painel web, o Serviço permite, entre
          outros recursos:
        </p>
        <ul>
          <li>visualizar a tela do aparelho ao vivo e controlá-lo (mouse, teclado e toques);</li>
          <li>organizar, monitorar e manter uma frota de dispositivos à distância;</li>
          <li>executar ações de manutenção, como reinício, instalação de aplicativos e envio de comandos.</li>
        </ul>
      </>
    ),
  },
  {
    h: 'Cadastro e conta',
    body: (
      <>
        <p>
          Para usar o Serviço é necessário criar uma conta com informações verdadeiras e mantê-las atualizadas. Você é
          responsável por manter a confidencialidade das suas credenciais e por todas as atividades realizadas na sua conta.
        </p>
        <p>Recomendamos ativar a autenticação em duas etapas (2FA) e usar senhas fortes e exclusivas.</p>
      </>
    ),
  },
  {
    h: 'Autorização e uso adequado',
    body: (
      <>
        <p>
          Você declara que <strong>possui autorização legítima</strong> para instalar o agente e acessar remotamente cada
          dispositivo vinculado à sua conta — seja por ser o proprietário, por administrá-lo ou por ter obtido consentimento
          de quem o opera. O uso do NodeGate para acessar dispositivos sem autorização é estritamente proibido.
        </p>
        <p>Ao usar o Serviço, você concorda em não:</p>
        <ul>
          <li>violar leis, direitos de terceiros ou a privacidade de outras pessoas;</li>
          <li>monitorar pessoas sem base legal ou sem a devida transparência;</li>
          <li>distribuir malware, tentar burlar a segurança ou sobrecarregar a infraestrutura;</li>
          <li>revender ou sublicenciar o Serviço sem autorização por escrito.</li>
        </ul>
        <p>Você é o único responsável pelo uso que faz do acesso remoto e pelos dados a que tem acesso por meio dele.</p>
      </>
    ),
  },
  {
    h: 'Teste grátis, planos e pagamento',
    body: (
      <>
        <p>
          Oferecemos um período de teste gratuito. Ao final, você pode escolher um plano pago. Os preços e limites vigentes
          são os exibidos no painel e na página de preços. Assinaturas são cobradas de forma recorrente até o cancelamento.
        </p>
        <p>
          Você pode cancelar a qualquer momento; o cancelamento interrompe as cobranças futuras e mantém o acesso até o fim do
          período já pago. Tributos aplicáveis podem ser acrescidos conforme a legislação.
        </p>
      </>
    ),
  },
  {
    h: 'Propriedade intelectual',
    body: (
      <p>
        O NodeGate, incluindo marca, logotipo, software, interface e conteúdos, é protegido por direitos de propriedade
        intelectual e pertence à NodeGate ou a seus licenciadores. Concedemos a você uma licença limitada, não exclusiva e
        intransferível para usar o Serviço conforme estes Termos. Os dados que você insere continuam seus.
      </p>
    ),
  },
  {
    h: 'Disponibilidade, suporte e mudanças',
    body: (
      <p>
        Trabalhamos para manter o Serviço disponível e seguro, mas ele é fornecido &quot;no estado em que se encontra&quot;,
        sem garantia de disponibilidade ininterrupta. Podemos evoluir, alterar ou descontinuar recursos, avisando com
        antecedência razoável quando a mudança for relevante.
      </p>
    ),
  },
  {
    h: 'Limitação de responsabilidade',
    body: (
      <p>
        Na máxima extensão permitida pela lei, a NodeGate não se responsabiliza por danos indiretos, lucros cessantes, perda
        de dados ou interrupções decorrentes do uso ou da impossibilidade de uso do Serviço. Nossa responsabilidade total, em
        qualquer hipótese, fica limitada ao valor pago por você nos 12 meses anteriores ao evento que originou a demanda.
      </p>
    ),
  },
  {
    h: 'Suspensão e rescisão',
    body: (
      <p>
        Podemos suspender ou encerrar contas que violem estes Termos ou que representem risco à segurança de terceiros ou da
        Plataforma. Você pode encerrar sua conta a qualquer momento. Após o encerramento, podemos reter dados pelo prazo
        necessário ao cumprimento de obrigações legais.
      </p>
    ),
  },
  {
    h: 'Alterações destes Termos',
    body: (
      <p>
        Podemos atualizar estes Termos para refletir mudanças legais ou do Serviço. Avisaremos sobre alterações relevantes
        pelos canais da conta. O uso continuado após a vigência das alterações representa concordância com a nova versão.
      </p>
    ),
  },
  {
    h: 'Legislação e foro',
    body: (
      <p>
        Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro do domicílio do consumidor
        para dirimir eventuais controvérsias, quando aplicável a legislação consumerista.
      </p>
    ),
  },
];

export default function TermosPage() {
  return (
    <LegalPage
      title="Termos de uso"
      updated={UPDATED}
      intro={<p>Estes Termos explicam as regras para usar o NodeGate. Leia com atenção — ao usar o Serviço, você concorda com eles.</p>}
      sections={SECTIONS}
    />
  );
}
