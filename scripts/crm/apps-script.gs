/**
 * CRM simples do Linkando Design: cada lead do site vira uma linha na aba "Leads".
 *
 * Passo a passo (uma vez):
 *  1. Crie uma planilha Google na conta do estúdio (ex.: "CRM Linkando Design").
 *  2. Extensões → Apps Script. Apague o código de exemplo e cole este arquivo inteiro.
 *  3. Configurações do projeto (engrenagem) → Propriedades do script → Adicionar propriedade:
 *     nome CRM_SECRET, valor: um texto aleatório longo (ex.: 40+ caracteres de um gerador de senhas).
 *  4. No editor, selecione a função "setup" e clique em Executar. Autorize o acesso à planilha.
 *     Isso cria a aba "Leads", os cabeçalhos e o menu de Etapa.
 *  5. Implantar → Nova implantação → tipo "App da Web".
 *     Executar como: "Eu". Quem pode acessar: "Qualquer pessoa". Implantar.
 *     Copie a URL terminada em /exec.
 *  6. No .env.local e nas variáveis da Vercel:
 *     CRM_WEBHOOK_URL = a URL copiada no passo 5
 *     CRM_WEBHOOK_SECRET = o mesmo valor de CRM_SECRET do passo 3
 *
 *  7. Gatilhos (ícone de relógio) → Adicionar gatilho → função "purgeOld", baseado no tempo,
 *     mensal. Apaga as linhas com mais de 2 anos, como promete o aviso de privacidade do site.
 *
 * Se mudar o código depois, faça Implantar → Gerenciar implantações → editar → Nova versão,
 * para a URL continuar a mesma.
 *
 * A planilha é privada: fica na conta Google do estúdio. "Qualquer pessoa" na implantação
 * significa só que o site consegue chamar a URL; quem não tem o CRM_SECRET é recusado.
 */

const CRM_SHEET = "Leads";

const CRM_HEADERS = [
  "Data",
  "Código",
  "Origem",
  "Diagnóstico",
  "Idioma",
  "Nome",
  "E-mail",
  "Telefone",
  "Empresa",
  "Negócio",
  "Serviços",
  "Problema / objetivo",
  "Prazo",
  "Investimento declarado",
  "Decisão",
  "Classe",
  "Faixa interna",
  "Essencial",
  "Recomendado",
  "Completo",
  "Etapa",
  "Próxima ação",
  "Data da próxima ação",
  "Valor fechado",
  "Motivo da perda",
  "Chamada antes",
  "Observações",
  "Conversa",
];

const CRM_STAGES = [
  "Novo",
  "Contato feito",
  "Reunião marcada",
  "Proposta enviada",
  "Proposta aceita",
  "Negociação",
  "Contrato enviado",
  "Contrato assinado",
  "Ganho",
  "Perdido",
  "Fora do perfil",
];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty("CRM_SECRET");
    if (!expected || body.secret !== expected) return crmJson_({ ok: false, error: "secret" });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const sheet = getLeadSheet_();
      if (sheet.getRange(1, 1).getValue() === "") prepareSheet_(sheet);
      if (body.update) return updateLead_(sheet, body.update);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const row = body.row || {};
      sheet.appendRow(headers.map((h) => (h === "Código" ? codeCell_(row[h]) : safeCell_(row[h]))));
    } finally {
      lock.releaseLock();
    }
    return crmJson_({ ok: true });
  } catch (err) {
    return crmJson_({ ok: false, error: String(err) });
  }
}

// Rode uma vez, manualmente, no editor: cria a aba, os cabeçalhos, a validação e congela a linha 1.
function setup() {
  prepareSheet_(getLeadSheet_());
}

function getLeadSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(CRM_SHEET) || ss.insertSheet(CRM_SHEET);
}

function prepareSheet_(sheet) {
  const headerRange = sheet.getRange(1, 1, 1, CRM_HEADERS.length);
  headerRange.setValues([CRM_HEADERS]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  const stage = CRM_HEADERS.indexOf("Etapa") + 1;
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(CRM_STAGES, true).build();
  sheet.getRange(2, stage, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(rule);
}

// Texto que começa com = + - @ vira fórmula na planilha: prefixa com apóstrofo para ficar como texto.
function safeCell_(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string" && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

// Código do lead sempre como texto: um código só com dígitos (ou "12e…") viraria número e não acharia a linha.
function codeCell_(v) {
  return v ? "'" + String(v) : "";
}

// Atualiza o lead cujo "Código" bate com update.code. Procura de baixo para cima (a linha mais nova).
function updateLead_(sheet, update) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const codeCol = headers.indexOf("Código") + 1;
  const last = sheet.getLastRow();
  if (!update.code || codeCol < 1 || last < 2) return crmJson_({ ok: false, error: "not_found" });

  const codes = sheet.getRange(2, codeCol, last - 1, 1).getValues();
  let row = 0;
  for (let i = codes.length - 1; i >= 0; i--) {
    if (String(codes[i][0]) === String(update.code)) {
      row = i + 2;
      break;
    }
  }
  if (!row) return crmJson_({ ok: false, error: "not_found" });

  const fields = update.fields || {};
  headers.forEach((h, i) => {
    if (Object.prototype.hasOwnProperty.call(fields, h)) sheet.getRange(row, i + 1).setValue(safeCell_(fields[h]));
  });
  const obs = headers.indexOf("Observações") + 1;
  if (update.note && obs > 0) {
    const cell = sheet.getRange(row, obs);
    const prev = String(cell.getValue() || "");
    const stamp = Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy");
    cell.setValue(safeCell_((prev ? prev + " · " : "") + stamp + ": " + update.note));
  }
  return crmJson_({ ok: true });
}

function crmJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


// Apaga as linhas com mais de 2 anos (coluna "Data"). Rodar por gatilho mensal (passo 7).
function purgeOld() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CRM_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const col = headers.indexOf("Data");
  if (col < 0) return;
  const limit = Date.now() - 730 * 24 * 60 * 60 * 1000;
  const values = sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    const time = new Date(values[i][0]).getTime();
    if (time && time < limit) sheet.deleteRow(i + 2);
  }
}
