# Rota Certa — Sistema de Excursões

Base de projeto em **Next.js (App Router) + TypeScript + Tailwind CSS** para
gestão de excursões, passageiros e reservas, usando **Firebase Firestore** com
cache offline persistente. Sem autenticação: ideal para prototipação e
validação do domínio.

## O que está incluído

- **Painel administrativo** em `/admin`, com criação, edição e exclusão de
  excursões e acompanhamento em tempo real de ocupação e financeiro.
- Página de gestão por excursão em `/admin/excursoes/[id]`, com abas de
  passageiros/financeiro, poltronas/quartos e lista oficial para impressão.
- **Pré-cadastro público** em `/reserva/[slug]`, mobile-first, com dados do
  passageiro, contato de emergência, observações médicas, ponto de embarque e
  crianças de colo. Valida CPF, idade de colo e vagas pagantes restantes em
  tempo real, e ao final oferece o envio do comprovante pelo WhatsApp.
- **Check-in de embarque** em `/checkin/[id]`, otimizado para uso com uma mão
  na porta do veículo: alternância entre ida/volta, filtros por ponto e tipo,
  busca por nome/CPF/poltrona, cartões grandes com saldo pendente e confirmação
  de embarque em um toque, com contador fixo de embarcados.
- Cadastro de **excursões** de dois tipos: `bate_volta` e `pernoite`.
- **Datas e horários** de saída/retorno (`dataSaida`, `horarioSaida`,
  `dataRetorno`, `horarioRetorno`), exibidos no painel, na lista oficial e no
  pré-cadastro. Em bate e volta, a data de retorno assume a data de saída
  quando fica em branco.
- **Pontos de embarque** com nome, horário e ordem (ordenáveis no formulário).
- **Quartos** com nome e capacidade (apenas em excursões de pernoite).
- **Passageiros** do tipo `pagante` e `colo`. Passageiros de colo não consomem
  `vagasPagantes`; a idade limite de colo é configurável por excursão.
- **Reservas** com `valorBrutoAcordado`, `taxaCartao`, `valorPago`,
  `formaPagamento` (`pix`, `dinheiro`, `cartao`) e `statusPagamento`
  (`pendente`, `sinal_pago`, `quitado`).
- Resumo financeiro calculado em tempo real: valor bruto, taxas, valor pago,
  receita líquida (`valorPago - taxaCartao`), saldo a receber, custos fixos e
  variáveis, ponto de equilíbrio e lucro líquido projetado.
- **Mínimo de pacotes** calculado no formulário conforme valor do pacote,
  vagas e custos. O campo de custos variáveis guarda o **orçamento total** da
  excursão; o custo unitário é rateado pelas vagas. O cálculo usa `Math.ceil`,
  alerta quando o valor não cobre o custo variável unitário e compara com as
  vagas disponíveis. O valor é salvo na excursão e aparece no painel e no
  detalhe com o total de passageiros necessários e quantos ainda faltam.
- **Mapa de poltronas** e **ocupação dos quartos** com atribuição rápida.
- **Galeria de fotos e vídeos** por excursão: upload múltiplo e **unsigned**
  direto para o **Cloudinary**, com pré-visualização, progresso, exclusão,
  validação de formato/tamanho (fotos JPG/PNG/WEBP até 10 MB; vídeos MP4/WEBM
  até 100 MB) e opção de adicionar link externo. A galeria aparece na página
  pública com player `controls playsInline preload="metadata"`.
- **Catálogo público** em `/pacotes`, listando apenas excursões abertas ou
  lotadas, com capa, destino, datas, valor, vagas restantes e link para o
  pré-cadastro. Não expõe custos, observações ou dados internos.
- Botões **Copiar link** e **Compartilhar** no painel (catálogo) e no cadastro
  de uma nova excursão (link público da reserva, com WhatsApp como fallback).
- **Lista oficial** para impressão, ordenada por ponto de embarque (motorista)
  ou alfabeticamente (ANTT/seguro), incluindo passageiros de colo.
- Links de **WhatsApp** para cobrança de saldo ou confirmação de reserva.
- Firestore com `persistentLocalCache` + `persistentMultipleTabManager`
  (cache em IndexedDB compartilhado entre abas / uso offline).
- Botão de **seed** na home que cria uma excursão de teste completa.

## Requisitos

- Node.js 20+
- Um projeto no [Firebase Console](https://console.firebase.google.com/) com
  **Cloud Firestore** habilitado.
- Uma conta no [Cloudinary](https://cloudinary.com/) com um **upload preset
  unsigned** (o projeto usa `excursoes_preset` por padrão).

## Como rodar

```bash
npm install
cp .env.local.example .env.local
```

Preencha o `.env.local` com as credenciais do app Web do seu projeto Firebase
(Console > Configurações do projeto > Seus apps) e, opcionalmente, com
`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` e `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`
(defaults: `ljczapc9` e `excursoes_preset`). Defina também
`NEXT_PUBLIC_WHATSAPP_ORGANIZADOR` com o número do organizador (somente dígitos,
com DDI e DDD) para os atalhos de WhatsApp. Depois:

```bash
npm run dev
```

Abra http://localhost:3000 e clique em **Criar excursão de teste**, ou acesse
diretamente o painel em http://localhost:3000/admin.

> Para o seed e o painel funcionarem sem autenticação, as regras do Firestore
> precisam permitir leitura/escrita nesse ambiente de desenvolvimento. Exemplo
> para testes (NÃO use em produção):
>
> ```
> rules_version = '2';
> service cloud.firestore {
>   match /databases/{database}/documents {
>     match /{document=**} {
>       allow read, write: if true;
>     }
>   }
> }
> ```
>
> O upload de fotos/vídeos é feito direto do navegador para o **Cloudinary**
> (upload unsigned). No painel do Cloudinary, crie/ajuste o preset indicado em
> `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` como **Unsigned** e permita imagens e
> vídeos. Não é necessário configurar Cloud Storage no Firebase.
>
> Como o upload é unsigned, a exclusão do arquivo no Cloudinary não é feita pelo
> navegador: remover uma mídia apenas a retira da galeria da excursão. Para
> apagar definitivamente, use o painel do Cloudinary.

## Painel administrativo

| Rota                      | Função                                                                    |
| ------------------------- | ------------------------------------------------------------------------- |
| `/`                       | Home com lista de excursões, link para o pré-cadastro e acesso ao painel  |
| `/admin`                  | Dashboard com cards por excursão, busca, filtro e ações de CRUD           |
| `/admin/excursoes/[id]`   | Passageiros/financeiro, mapa de poltronas/quartos e lista oficial         |
| `/pacotes`                | Catálogo público de pacotes com capa, datas, valor e vagas                |
| `/reserva/[slug]`         | Pré-cadastro público da excursão identificada pelo `slug`                 |
| `/checkin/[id]`           | Check-in mobile de ida/volta, com filtros e confirmação em um toque       |

O dashboard calcula, para cada excursão:

- vagas pagantes ocupadas × `vagasPagantes`;
- quantidade de crianças de colo;
- receita líquida (`valorPago - taxaCartao`);
- ponto de equilíbrio em passageiros pagantes;
- lucro líquido projetado (receita acordada − taxas − custos fixos − variáveis).

A lista oficial usa `window.print()` e formata a página para impressão,
incluindo nome completo, tipo (pagante/colo), CPF/RG, nascimento, telefone,
contato de emergência, ponto/horário de embarque, quarto e poltrona.

## Check-in de embarque

A rota `/checkin/[id]` é independente do layout administrativo e foi desenhada
para uso rápido no celular, na porta do veículo:

- alterna entre **Ida** (`checkinIda`) e **Volta** (`checkinVolta`);
- filtra por ponto de embarque, tipo (pagante/colo) e busca por nome, CPF ou
  poltrona;
- mostra cartões grandes com ponto/horário, telefone, contato de emergência e
  destaque para saldo pendente (`valorBrutoAcordado - valorPago`);
- confirma ou desfaz o embarque em um toque, com atualização otimista e
  sincronização pelo cache offline do Firestore;
- mantém no rodapé o contador `Embarcados: X / Total: Y` da lista filtrada,
  incluindo crianças de colo.

## Scripts

```bash
npm run dev     # servidor de desenvolvimento
npm run build   # build de produção
npm start       # inicia o build de produção
```

## Estrutura

```
src/
├── app/
│   ├── admin/
│   │   ├── layout.tsx                    # layout do painel
│   │   ├── page.tsx                      # dashboard
│   │   └── excursoes/[id]/page.tsx       # gestão da excursão
│   ├── checkin/[id]/page.tsx             # check-in mobile de embarque
│   ├── pacotes/page.tsx                  # catálogo público de pacotes
│   ├── reserva/[slug]/page.tsx           # pré-cadastro público
│   ├── layout.tsx
│   ├── page.tsx                          # home + seed
│   └── globals.css
├── components/
│   ├── admin/
│   │   ├── admin-dashboard.tsx           # cards e ações do dashboard
│   │   ├── excursao-detalhe.tsx          # página da excursão com abas
│   │   ├── excursao-form-modal.tsx       # formulário de excursão
│   │   ├── lista-oficial-tab.tsx         # lista para impressão
│   │   ├── mapa-tab.tsx                  # poltronas e quartos
│   │   ├── pagamento-modal.tsx           # edição de pagamento
│   │   ├── passageiro-form-modal.tsx     # cadastro de passageiro
│   │   ├── passageiros-tab.tsx           # tabela e filtros
│   │   └── ui.tsx                        # modal, campos, botões e cards
│   ├── home-panel.tsx                    # hero + seed + lista
│   ├── seed-panel.tsx                    # botão e feedback do seed
│   ├── excursoes-lista.tsx               # excursões do Firestore
│   ├── checkin/checkin-panel.tsx         # lista de embarque e confirmações
│   ├── pacotes/catalogo-pacotes.tsx      # catálogo público de pacotes
│   └── reserva/reserva-publica.tsx       # formulário público e confirmação
├── hooks/
│   ├── use-admin-data.ts                 # assinaturas em tempo real
│   ├── use-catalogo-pacotes.ts           # pacotes públicos + vagas
│   └── use-reserva-publica.ts            # excursão por slug + vagas ao vivo
├── lib/
│   ├── admin.ts                          # slug, idade, WhatsApp e utilidades
│   ├── financeiro.ts                     # mínimo de pacotes e projeções
│   ├── reserva.ts                        # validação e WhatsApp do pré-cadastro
│   ├── firebase.ts                       # init + Firestore (cache offline)
│   ├── format.ts                         # moeda e datas pt-BR
│   └── share.ts                          # copiar link e compartilhar (WhatsApp)
├── services/
│   ├── firestore.ts                      # CRUD, resumo financeiro e seed
│   └── storage.ts                        # upload unsigned no Cloudinary
└── types/
    └── index.ts                          # tipos e labels do domínio
```

## Coleções do Firestore

| Coleção       | Conteúdo                                                         |
| ------------- | ---------------------------------------------------------------- |
| `excursoes`   | Dados da viagem, custos, pontos de embarque, quartos e `midias`  |
| `passageiros` | Passageiro + vínculo com excursão, ponto de embarque e quarto    |
| `reservas`    | Passageiro + valores acordados, taxa, valor pago, status e check-in ida/volta |

As fotos e vídeos ficam no **Cloudinary**. Cada item de `midias` guarda `url`
(`secure_url` ou link externo), `tipo` (`imagem`/`video`), `nome`, `publicId` e,
quando disponíveis, largura, altura, duração e tamanho. Excursões antigas sem
`midias` continuam funcionando; entradas gravadas como `foto` são lidas como
`imagem`.

O `excursaoId` em `passageiros` e `reservas` é a chave de vínculo. A exclusão de
uma excursão remove em cascata seus passageiros e reservas. Documentos antigos
(campos `nome`, `dataIda`, `dataVolta`, `valorPadraoPagante`) são normalizados
na leitura para o modelo atual.
