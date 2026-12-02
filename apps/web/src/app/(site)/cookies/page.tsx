import type { Metadata } from 'next';
import { LegalPage, type Section } from '@/components/Legal';

export const metadata: Metadata = {
  title: 'Política de cookies',
  description: 'Como o NodeGate usa cookies e tecnologias semelhantes, e como você pode gerenciá-los.',
  alternates: { canonical: '/cookies' },
};

const UPDATED = '6 de outubro de 2026';

const SECTIONS: Section[] = [
  {
    h: 'O que são cookies',
    body: (
      <p>
        Cookies são pequenos arquivos salvos no seu navegador quando você acessa um site. Eles permitem lembrar informações
        entre páginas e sessões — por exemplo, manter você conectado ao painel.
      </p>
    ),
  },
  {
    h: 'Cookies que usamos',
    body: (
      <>
        <ul>
          <li>
            <strong>Essenciais:</strong> necessários para o funcionamento do Serviço, como o cookie de sessão que mantém seu
            login no painel e protege contra fraudes. Sem eles, o painel não funciona.
          </li>
          <li>
            <strong>Preferências:</strong> guardam escolhas suas na interface (por exemplo, o estado de painéis), para melhorar
            a experiência.
          </li>
          <li>
            <strong>Medição de anúncios (opcional):</strong> com a sua permissão, a tag do Google Ads registra se uma visita que
            veio de um anúncio nosso resultou em cadastro. Ela só grava cookies depois que você clica em &quot;Aceitar&quot; no aviso
            de cookies; se você recusar, nenhum cookie de publicidade é salvo.
          </li>
        </ul>
        <p>
          Para mudar a sua escolha, apague os dados deste site nas configurações do navegador e o aviso aparecerá de novo.
        </p>
      </>
    ),
  },
  {
    h: 'Como gerenciar',
    body: (
      <p>
        Você pode apagar ou bloquear cookies nas configurações do seu navegador. Note que bloquear os cookies essenciais
        impede o login e o uso do painel.
      </p>
    ),
  },
  {
    h: 'Alterações',
    body: (
      <p>
        Podemos atualizar esta Política de cookies. A data no topo indica a versão vigente. Para dúvidas, fale com{' '}
        <a href="mailto:contato@nodegate.com.br">contato@nodegate.com.br</a>.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return (
    <LegalPage
      title="Política de cookies"
      updated={UPDATED}
      intro={<p>Usamos o mínimo de cookies necessário para o NodeGate funcionar com segurança. Veja abaixo os detalhes.</p>}
      sections={SECTIONS}
    />
  );
}
