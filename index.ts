import { createClient } from "npm:@supabase/supabase-js@2";

type Obj = Record<string, unknown>;
type Scalar = string | number | boolean;
type Fields = Record<string, Scalar>;
const CONFIG: Record<string,{provider:string,api:string,cost:number}> = {
  consulta_completa:{provider:"Fetch Brasil",api:"placa_crv",cost:20},
  codigo_crv:{provider:"Fetch Brasil",api:"placa_crv",cost:20},
  base_estadual:{provider:"Fetch Brasil",api:"renavam_base_estadual",cost:10},
  placa_senatran:{provider:"Fetch Brasil",api:"bin_placa",cost:3},
  veiculo_agregados:{provider:"APIBrasil",api:"agregados-renavam",cost:140},
  historico_vistorias:{provider:"Fetch Brasil",api:"laudo_veicular_historico",cost:10},
  renajud:{provider:"Fetch Brasil",api:"renajud_restricoes",cost:15},
  historico_multas:{provider:"Fetch Brasil",api:"renainf_multas",cost:15},
  historico_veicular_premium:{provider:"Fetch Brasil",api:"hist_veicular",cost:75},
  consulta_veicular_cadastral:{provider:"Fetch Brasil",api:"analise_risco",cost:450},
  historico_emissoes_crv:{provider:"Fetch Brasil",api:"renavam_historico_crv",cost:16},
};
const cors={"Access-Control-Allow-Origin":"https://tecmedclin-bit.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const obj=(x:unknown):Obj=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Obj:{};
const list=(x:unknown):Obj[]=>Array.isArray(x)?x.filter(y=>y!==null&&typeof y==="object"&&!Array.isArray(y)).map(obj):[];
const norm=(x:unknown)=>typeof x==="string"?x.trim().toUpperCase().replace(/[ -]/g,""):"";
const valid=(x:string)=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(x);
const modern=(x:string)=>/^[A-Z]{3}\d{4}$/.test(x)?x.slice(0,4)+"ABCDEFGHIJ"[Number(x[4])]+x.slice(5):x;
const equivalent=(a:unknown,b:string)=>valid(norm(a))&&modern(norm(a))===modern(b);
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
function put(to:Fields,k:string,x:unknown){if(typeof x==="string"&&x.trim()&&x.length<=180)to[k]=x.trim();else if(typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x))to[k]=x;}
function map(to:Fields,from:Obj,pairs:Record<string,string>){for(const [k,s] of Object.entries(pairs))put(to,k,from[s]);}
function count(x:unknown):number|null {if(typeof x!=="number"&&typeof x!=="string")return null; if(!/^\d+$/.test(String(x)))return null;const n=Number(x);return Number.isSafeInteger(n)&&n>=0?n:null;}
function setCount(to:Fields,k:string,x:unknown){const n=count(x);if(n!==null)to[k]=n;}
function check(x:unknown,placa:string){if(!equivalent(x,placa))throw Error("Identificacao divergente");}
function requiredArray(x:unknown):unknown[]{if(!Array.isArray(x))throw Error("Lista ausente");return x;}
const riskFlags=["roubo_furto","renajud","alienacao_fiduciaria","gravame_registrado","leilao","recall","comunicacao_venda_ativa","pendencia_crv","vistoria_nao_conforme","licenciamento_ano_atual"];
const historyFlags=["leilao","remarketing_seguradora","uso_policial","ex_frota_publica","ex_locadora","remarketing_banco","restricao_seguro","roubo_furto","indenizacao_integral","sinistro_recuperado","recuperado_sinistro","acidente","acidente_detalhado","atendimento_sinistro","danos_avarias","chassi_adulterado","uso_em_crime","taxi_pcd","laudo_cautelar","quilometragem","grande_frotista","frota_empresa_privada","demanda_judicial","salvados","exposicao_sinistro"];
function flags(to:Fields,from:Obj,keys:string[]){for(const k of keys)if(typeof from[k]==="boolean")put(to,k,from[k]);}
function parse(codigo:string,raw:unknown,placa:string,identificadoresProfissionais=false){
 const root=obj(raw), central=obj(root.api_central);
 const hasCentral=Object.hasOwn(root,"api_central");
 // Metadados podem estar em api_central e os dados na raiz.
 if(codigo!=="veiculo_agregados"&&(root.success===false||root.sucesso===false||central.success===false||central.sucesso===false||root.error===true||central.error===true))throw Error("Consulta nao confirmada");
 if(codigo!=="veiculo_agregados"&&hasCentral&&central.success!==true&&central.sucesso!==true)throw Error("Consulta nao confirmada");
 const r:Obj=hasCentral?{...central,...root,success:central.success??root.success,sucesso:central.sucesso??root.sucesso}:root;
 // Base Estadual: aceita os dados na raiz ou dentro de data.
 // Não substitui um resultado negativo por um resultado positivo.
 if(codigo==="base_estadual"){
   const payloads=[obj(root.data),obj(central.data)];
   for(const d of payloads){
     if(d.success===false||d.sucesso===false||d.error===true)throw Error("Consulta nao confirmada");
   }
   for(const d of payloads){
     for(const k of ["placa","veiculo","carga","debito","restricoes"]){
       if(r[k]===undefined||r[k]===null)r[k]=d[k]??r[k];
     }
     if(d.placa!==undefined&&d.placa!==null)check(d.placa,placa);
     const dv=obj(d.veiculo);
     if(dv.placa!==undefined&&dv.placa!==null)check(dv.placa,placa);
   }
 }
 const campos:Fields={},itens:Fields[]=[];
 const add=(item:Fields)=>{if(Object.keys(item).length)itens.push(item);};
 const limit=(rows:unknown[])=>{if(rows.length>200)campos.lista_parcial=true;return list(rows).slice(0,200);};
 if(codigo==="veiculo_agregados"){
   if(root.error!==false||root.homolog===true||root.status_code!==200&&root.status_code!=="200")throw Error("Consulta nao confirmada");
   const v=obj(root.data);check(v.placa,placa);
   map(campos,v,{marca_modelo:"marcaModelo",marca:"marca",modelo:"modelo",cor:"corVeiculo",combustivel:"combustivel",ano_fabricacao:"anoFabricacao",ano_modelo:"anoModelo",tipo:"tipoVeiculo",categoria:"categoria",municipio:"municipio",uf:"uf",potencia:"potencia",cilindradas:"cilindradas",lotacao:"capacidadePassageiro",pbt:"pbt",cmt:"capMaxTracao",carroceria:"tipoCarroceria"});
   if(!campos.marca_modelo&&!campos.modelo)throw Error("Dados ausentes");
 }else if(codigo==="historico_vistorias"){
   if(r.status!=="success")throw Error("Consulta nao confirmada");check(r.placa,placa);
   const rows=requiredArray(r.vistorias);setCount(campos,"total_registros",r.total_registros);
   for(const v of limit(rows)){check(v.placa,placa);const i:Fields={};map(i,v,{data:"data_emissao",empresa:"ecv",situacao:"status"});add(i);}
   campos.registros_exibidos=itens.length;campos.lista_parcial=campos.lista_parcial===true||typeof campos.total_registros==="number"&&campos.total_registros>itens.length;
   if(campos.total_registros===undefined)throw Error("Total ausente");
 }else{
   if(r.success!==true&&r.sucesso!==true)throw Error("Consulta nao confirmada");
   switch(codigo){
   case "codigo_crv": {
     // Consulta documental: somente após a autorização específica validada no banco.
     check(r.placa,placa);check(obj(r.veiculo).placa,placa);
     const codigoCrv=obj(r.crv).codigo;
     if(typeof codigoCrv!=="string"||!/^\d{11}$/.test(codigoCrv)||/^0+$/.test(codigoCrv))throw Error("Dado documental ausente");
     campos.codigo_seguranca_crv=codigoCrv;
     break;
   }
   case "consulta_completa": {
     const v=obj(r.veiculo);check(r.placa,placa);check(v.placa,placa);
     map(campos,v,{marca_modelo:"marca_modelo",uf:"uf",municipio:"localidade",cor:"cor",combustivel:"combustivel",especie:"especie",tipo:"tipo",categoria:"categoria",ano_fabricacao:"ano_fabricacao",ano_modelo:"ano_modelo",potencia:"potencia",cilindradas:"cilindradas",lotacao:"lotacao",eixos:"eixos",pbt:"pbt",chassi_remarcado:"chassi_remarcado",atualizacao:"cadastrado_em"});
     map(campos,obj(v.licenciamento),{licenciamento_validade:"validade"});
     const rest=obj(v.restricoes);setCount(campos,"restricoes_total",rest.total);setCount(campos,"restricoes_administrativas",rest.administrativas);setCount(campos,"restricoes_renajud",rest.renajud);
     if(!campos.marca_modelo)throw Error("Dados ausentes");
     // Complementos do serviço: campos técnicos explícitos, sem JSON bruto.
     // O armazenamento comum já aceita tipo, codigo e descricao em cada item.
     const detalhe=(tipo:string,campo:string,valor:unknown)=>{
       const limpo:Fields={};
       put(limpo,"descricao",typeof valor==="boolean"?(valor?"Sim":"Não"):valor);
       if(limpo.descricao!==undefined)add({tipo,codigo:campo,descricao:limpo.descricao});
     };
     const ident="Identificação veicular";
     if(identificadoresProfissionais){
       const anterior=norm(v.placa_anterior);
       if(valid(anterior))detalhe(ident,"placa_anterior",anterior);
       if(typeof v.chassi==="string"&&/^[A-HJ-NPR-Z0-9]{17}$/i.test(v.chassi))detalhe(ident,"chassi",v.chassi);
       if(typeof v.renavam==="string"&&/^\d{9,11}$/.test(v.renavam))detalhe(ident,"renavam",v.renavam);
       if(typeof v.motor==="string"&&/^[A-Z0-9./ -]{1,40}$/i.test(v.motor))detalhe(ident,"motor",v.motor);
     }
     detalhe("Características","grupo",v.grupo);
     detalhe("Características","montagem",v.montagem);
     detalhe("Características","nacional",v.nacional);
     detalhe("Registro e licenciamento","uf_destino",v.uf_destino);
     detalhe("Registro e licenciamento","emplacado_em",v.emplacado_em);
     detalhe("Registro e licenciamento","uf_faturamento",obj(v.faturado).uf);
     // A fonte pode retornar apenas o ano do licenciamento, sem data de validade.
     const licAno=obj(v.licenciamento).ano;
     if((typeof licAno==="number"||typeof licAno==="string")&&/^\d{4}$/.test(String(licAno))){
       detalhe("Registro e licenciamento","ano_licenciamento",String(licAno));
     }
     detalhe("Registro e licenciamento","via_crv",obj(r.crv).via);
     if(Array.isArray(rest.itens)){
       for(const item of rest.itens.slice(0,150)){
         if(typeof item==="string")detalhe("Restrições","restricao_descricao",item);
       }
       if(rest.itens.length>150)campos.lista_parcial=true;
     }
     if(typeof rest.itens_descricao_limitada==="boolean"){
       detalhe("Restrições","descricao_limitada",rest.itens_descricao_limitada);
     }
     if(rest.itens_descricao_limitada===true)campos.lista_parcial=true;
     break;
   }
   case "base_estadual": {
     const v=obj(r.veiculo);
     // Uma identificação válida basta quando a outra não é fornecida.
     // Qualquer identificação fornecida deve corresponder à solicitação.
     const identificacoes=[root.placa,central.placa,obj(root.veiculo).placa,obj(central.veiculo).placa,r.placa,v.placa].filter(x=>x!==undefined&&x!==null&&x!=="");
     if(!identificacoes.length)throw Error("Identificacao ausente");
     for(const identificacao of identificacoes)check(identificacao,placa);
     map(campos,v,{marca_modelo:"cod_marca_modelo_descricao",cor:"cod_cor_descricao",ano_fabricacao:"ano_fabricacao",ano_modelo:"ano_modelo",tipo:"cod_tipo_veiculo_descricao",especie:"cod_especie_descricao",categoria:"cod_categoria_descricao",municipio:"cod_municipio_descricao",uf:"uf",potencia:"potencia",cilindradas:"cilindradas",lotacao:"capacidade_passageiros",carroceria:"cod_tipo_carroceria_descricao",atualizacao:"data_ultima_atualizacao_iso"});
     map(campos,obj(r.carga),{cmt:"cmt",pbt:"pbt",carga:"capacidade_carga",eixos:"num_eixos"});
     map(campos,obj(r.debito),{indicador_ipva_licenciamento:"cod_ipva_licenc",indicador_multas:"cod_multas"});
     if(Array.isArray(r.restricoes)){
       const rows=r.restricoes;
       for(const v of limit(rows)){const i:Fields={};map(i,v,{tipo:"desc_restricao"});add(i);}
       if(itens.length<Math.min(rows.length,200))campos.lista_parcial=true;
       campos.registros_exibidos=itens.length;
     }else{
       campos.lista_parcial=true;
       campos.situacao="Restricoes nao informadas pelo fornecedor";
     }
     if(!campos.marca_modelo)throw Error("Dados ausentes");break;
   }
   case "placa_senatran": {
     const d=obj(r.data),v=obj(d.veiculo);check(d.placa,placa);check(v.placa,placa);
     map(campos,v,{marca_modelo:"modelo_nome",marca:"marca_nome",cor:"cor_nome",combustivel:"combustivel_nome",ano_fabricacao:"ano_fabricacao",ano_modelo:"ano_modelo",tipo:"tipo_veiculo_nome",especie:"especie_veiculo_nome",municipio:"municipio_nome",uf:"municipio_uf",potencia:"potencia",cilindradas:"cilindradas",lotacao:"quantidade_passageiro",eixos:"eixos",pbt:"peso_bruto_total",carga:"capacidade_carga",cmt:"cap_maxima_tracao",carroceria:"carroceria_nome",atualizacao:"data_atualiacao",restricao_1:"restricao_1_nome",restricao_2:"restricao_2_nome",restricao_3:"restricao_3_nome",restricao_4:"restricao_4_nome"});
     if(!campos.marca_modelo)throw Error("Dados ausentes");break;
   }
   case "renajud": {
     check(r.placa,placa);if(r.placa_resposta!==undefined)check(r.placa_resposta,placa);
     const rows=requiredArray(r.restricoes);setCount(campos,"total_restricoes",r.quantidade);
     const p=obj(r.processo);setCount(campos,"ativas",p.qtde_restricoes_ativas);setCount(campos,"inativas",p.qtde_restricoes_inativas);
     for(const v of limit(rows)){const i:Fields={};map(i,v,{tipo:"desc_tipo_restricao",data:"data_inclusao_iso",hora:"hora_inclusao_iso",retirada:"retirada_em_iso"});put(i,"tribunal",p.codigo_tribunal);if(v.retirada_em_iso===null)i.situacao="Sem registro de retirada";add(i);}
     campos.registros_exibidos=itens.length;campos.lista_parcial=true; // abrangência de múltiplos processos ainda não confirmada
     if(campos.total_restricoes===undefined)throw Error("Total ausente");break;
   }
   case "historico_multas": {
     check(r.placa,placa);check(r.placa_resposta,placa);
     const rows=requiredArray(r.infracoes);setCount(campos,"total_registros",r.quantidade);
     for(const v of limit(rows)){const c=obj(v.ctb),i:Fields={};map(i,v,{codigo:"cod_infracao",descricao:"cod_infracao_descricao",data:"data_infracao_iso",orgao:"orgao_autuador"});map(i,c,{gravidade:"nivel_gravidade",pontos:"pontos",valor_referencia:"valor_multa",artigo:"artigo_ctb"});if(v.exigivel==="0"||v.exigivel==="1")i.exigivel=v.exigivel==="1";add(i);}
     campos.registros_exibidos=itens.length;campos.lista_parcial=campos.lista_parcial===true||typeof campos.total_registros==="number"&&campos.total_registros>itens.length||typeof r.message==="string"&&/limite/i.test(r.message);
     if(campos.total_registros===undefined)throw Error("Total ausente");break;
   }
   case "historico_veicular_premium": {
     check(r.placa,placa);flags(campos,obj(r.indicadores),historyFlags);
     const f=obj(obj(r.fipe).valores);map(campos,f,{fipe_valor:"valor_medio",fipe_mes:"mes_referencia"});
     const h=obj(r.historicos);
     // O fornecedor envia objetos de preenchimento mesmo para tem_registro=false.
     // Só publicar detalhes quando a seção confirma registro e existe conteúdo útil.
     const inserir=(tipo:string,i:Fields)=>{
       if(!Object.keys(i).length)return;
       if(itens.length>=200){campos.lista_parcial=true;return;}
       add({tipo,...i});
     };
     const detalhe=(tipo:string,rotulo:string,valor:unknown)=>{
       const i:Fields={};put(i,"descricao",valor);
       if(i.descricao!==undefined)inserir(tipo,{codigo:rotulo,...i});
     };
     const rows=(k:string)=>obj(h[k]).tem_registro===true?list(obj(h[k]).historico):[];
     const secoes:Record<string,{titulo:string,campos:Record<string,string>}>={
       leilao:{titulo:"Leilão",campos:{ano:"ano",empresa:"leiloeiro",lote:"lote"}},
       indenizacao_integral:{titulo:"Indenização integral",campos:{ano:"ano",empresa:"seguradora"}},
       remarketing_seguradora:{titulo:"Remarketing de seguradora",campos:{ano:"ano",empresa:"razao_social"}},
       remarketing_banco:{titulo:"Remarketing de banco",campos:{ano:"ano",empresa:"razao_social"}},
       ex_locadora:{titulo:"Ex-locadora",campos:{ano:"ano",empresa:"razao_social"}},
       ex_frota_publica:{titulo:"Ex-frota pública",campos:{ano:"ano",orgao:"orgao",uf:"uf",descricao:"texto"}},
       roubo_furto:{titulo:"Roubo ou furto",campos:{situacao:"tipo",data:"data",municipio:"local"}},
       acidente_detalhado:{titulo:"Acidente detalhado",campos:{data:"data_hora",municipio:"cidade_uf",situacao:"tipo_sinistro",descricao:"detalhamento"}},
       atendimento_sinistro:{titulo:"Atendimento de sinistro",campos:{data:"data_hora",municipio:"local",situacao:"classificacao"}},
       quilometragem:{titulo:"Quilometragem",campos:{data:"referencia",descricao:"km"}},
       laudo_cautelar:{titulo:"Laudo cautelar",campos:{data:"data",situacao:"resultado",descricao:"descricao"}},
       judicial_basico:{titulo:"Registro judicial",campos:{data:"data",tribunal:"tribunal",municipio:"comarca"}},
       judicial_detalhado:{titulo:"Registro judicial detalhado",campos:{data:"data",tribunal:"tribunal",municipio:"comarca",situacao:"tipo_acao"}},
       grande_frotista:{titulo:"Grande frotista",campos:{data:"data_compra",motivo:"canal_negociacao",descricao:"quantidade_veiculos"}},
     };
     const alertas:Record<string,string>={
       danos_avarias:"Danos e avarias",sinistro_recuperado_act:"Sinistro recuperado",
       recuperado_sinistro_brf:"Recuperação de sinistro",uso_policial:"Uso policial",
       ex_entidade_religiosa:"Ex-entidade religiosa",ex_seguranca_privada:"Ex-segurança privada",
       lojas_salvados:"Salvados",restricao_seguro:"Restrição de seguro",acidente:"Acidente",
       chassi_adulterado:"Chassi adulterado",uso_em_crime:"Uso em crime",
       frota_empresa_privada:"Frota de empresa privada",exposicao_sinistro:"Exposição a sinistro",
       taxi_pcd:"Táxi ou PCD",certificado_seguranca_veicular:"Certificado de segurança veicular",
       alteracao_caracteristicas:"Alteração de características"
     };
     for(const [k,titulo] of Object.entries(alertas))secoes[k]={titulo,campos:{situacao:"tipo",descricao:"texto"}};
     // Dados FIPE adicionais, sem afirmar que a data histórica seja a data atual.
     if(obj(r.fipe).tem_registro===true){
       const i:Fields={};map(i,f,{codigo:"codigo_fipe",data:"data_consulta"});inserir("Referência FIPE",i);
     }
     for(const [k,secao] of Object.entries(secoes)){
       for(const v of rows(k)){
         const i:Fields={};
         for(const [destino,origem] of Object.entries(secao.campos)){
           let valor=v[origem];
           // Alertas de risco podem conter um identificador completo do veículo.
           // O relatório de histórico não precisa repeti-lo.
           if(typeof valor==="string"&&destino==="descricao")valor=valor.replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi,"[identificador do veículo]");
           if(typeof valor==="string"&&valor.length>180){campos.lista_parcial=true;valor=valor.slice(0,177)+"...";}
           put(i,destino,valor);
         }
         // Um rótulo genérico sem nenhum outro dado não comprova detalhe.
         if(Object.keys(i).length===1&&i.situacao==="alerta")continue;
         inserir(secao.titulo,i);
       }
     }
     for(const v of rows("circulacao")){
       detalhe("Circulação","UF de aquisição zero km",v.adquirido_0km_uf);
       for(let i=1;i<=3;i++)detalhe("Circulação","Licenciamento "+i,v["licenciamento_"+i]);
     }
     for(const v of rows("alteracao_cadastro")){
       detalhe("Alteração cadastral","Inserção no RENAVAM",v.insercao_renavam);
       for(const a of list(v.alteracoes)){
         const i:Fields={};map(i,a,{descricao:"item",data:"data"});
         inserir("Alteração cadastral",i);
       }
     }
     const flagrantes=obj(h.flagrantes);
     if(flagrantes.tem_registro===true){
       const n=count(flagrantes.quantidade);
       if(n!==null)detalhe("Flagrantes","Quantidade informada",n);
     }
     // Não replicar bruto, documentos, nomes de titulares ou imagens base64
     // no histórico comum. As fotos não são parte desta alteração.
     if(!Object.keys(campos).length)throw Error("Indicadores ausentes");break;
   }
   case "consulta_veicular_cadastral": {
     check(r.placa,placa);const d=obj(r.dados),v=obj(d.veiculo);check(v.placa,placa);
     map(campos,v,{marca_modelo:"marca_modelo",cor:"cor",combustivel:"combustivel",ano_fabricacao:"ano_fabricacao",ano_modelo:"ano_modelo",tipo:"tipo",especie:"especie",categoria:"categoria",municipio:"municipio",uf:"uf",potencia:"potencia",cilindradas:"cilindradas",lotacao:"passageiros",carroceria:"carroceria",carga:"carga",atualizacao:"data_ultima_atualizacao"});
     flags(campos,obj(d.indicadores_risco),riskFlags);map(campos,obj(d.veredito),{nivel:"nivel",score:"score"});
     setCount(campos,"total_multas",obj(d.multas).total_registros);setCount(campos,"total_gravames",obj(d.financiamento).quantidade_gravames);setCount(campos,"gravames_ativos",obj(d.financiamento).quantidade_gravames_ativos);setCount(campos,"gravames_baixados",obj(d.financiamento).quantidade_gravames_baixados);setCount(campos,"total_titulares",obj(d.historico_proprietarios).total_titulares);
     if(!campos.marca_modelo)throw Error("Dados ausentes");break;
   }
   case "historico_emissoes_crv": {
     check(r.placa,placa);const rows=requiredArray(r.ocorrencias);setCount(campos,"total_registros",r.quantidade);
     for(const v of limit(rows)){const i:Fields={};map(i,v,{data:"autorizacao_em_iso",motivo:"desc_motivo_emissao",codigo:"motivo_emissao",via:"num_via_crv",uf:"uf_jurisdicao",municipio:"desc_munic_emplac",situacao:"desc_indicador_situacao"});add(i);}
     campos.registros_exibidos=itens.length;campos.lista_parcial=campos.lista_parcial===true||r.truncado===true||typeof campos.total_registros==="number"&&campos.total_registros>itens.length;
     if(campos.total_registros===undefined)throw Error("Total ausente");break;
   }
   default:throw Error("Servico nao integrado");
   }
 }
 return {placa,campos,itens};
}
function reply(status:number,data:Obj){return new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});}
const fail=(status:number,mensagem:string)=>reply(status,{sucesso:false,mensagem});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return fail(405,"Metodo nao permitido");
 try{
  const auth=req.headers.get("Authorization"),base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!auth?.startsWith("Bearer "))return fail(401,"Sessao invalida");
  if(!base||!anon||!role)return fail(503,"Servico indisponivel");
  const b=obj(await req.json().catch(()=>null)),codigo=typeof b.codigo==="string"?b.codigo:"",placa=norm(b.placa),chave=b.chave_requisicao,preco=b.preco_centavos;
  // Simulações internas: não consultam fornecedores nem movimentam saldo.
  if(b.simulacao===true){
   const permitidos=["cnh_foto","comunicacao_venda","renavam_frota","consulta_chassi","consulta_motor","score_credito","consulta_telefone","score_empresarial","historico_atpv","historico_crlv","historico_gravames","historico_proprietarios"];
   const clienteTeste=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
   const {data:sessao,error:erroTeste}=await clienteTeste.auth.getUser(auth.slice(7));
   if(erroTeste||!sessao.user||!sessao.user.email_confirmed_at||sessao.user.id!=="efd24800-fcc5-4984-83fe-38e1e92dd28c")return fail(403,"Teste nao autorizado");
   if(!permitidos.includes(codigo))return fail(400,"Servico fora do teste");
   const {data:catalogo,error:erroCatalogo}=await clienteTeste.rpc("ccv_catalogo_cliente_lote");
   const servico=Array.isArray(catalogo)?catalogo.find(r=>r.codigo===codigo&&r.tipo_acesso==="despachante"):null;
   if(erroCatalogo||!servico)return fail(403,"Teste nao autorizado");
   return reply(200,{sucesso:true,simulacao:true,codigo,nome:servico.nome,valor_debitado:0,custo_fornecedor:0,mensagem:"TESTE SIMULADO - SEM COBRANCA",resultado:{situacao:"Simulacao concluida",dados_ficticios:true}});
  }
  // Chassi: execução real com perfil e autorização documental validados no banco.
  if(codigo==="consulta_chassi"){
   const chassi=norm(b.chassi);
   if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(chassi)||!uuid(chave)||typeof preco!=="number"||!Number.isSafeInteger(preco)||preco<=0||b.confirmar!==true)return fail(400,"Solicitacao invalida");
   const cliente=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
   const {data:sessao,error:erroSessao}=await cliente.auth.getUser(auth.slice(7));
   const usuario=sessao?.user;
   if(erroSessao||!usuario||!usuario.email_confirmed_at)return fail(403,"Consulta nao autorizada");
   const tokenFetch=Deno.env.get("FETCHBRASIL_TOKEN");
   if(!tokenFetch||Deno.env.get("FETCHBRASIL_COMERCIAL_AUTORIZADO")!=="true")return fail(503,"Servico indisponivel");
   const banco=createClient(base,role,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:inicio,error:erroInicio}=await banco.rpc("ccv_iniciar_consulta_chassi",{p_usuario_id:usuario.id,p_chave_requisicao:chave,p_chassi:chassi,p_preco_centavos:preco});
   if(erroInicio){
    if(erroInicio.code!=="P0001")return fail(500,"Consulta requer conferencia");
    const permitidas=["Autorizacao documental pendente","Preco alterado","Saldo insuficiente","Servico indisponivel"];
    return fail(409,permitidas.includes(erroInicio.message)?erroInicio.message:"Consulta nao autorizada");
   }
   if(!inicio||inicio.nova!==true||inicio.status!=="processando"||typeof inicio.consulta_id!=="string"||typeof inicio.protocolo!=="string"||inicio.custo_centavos!==10)return fail(409,"Consulta requer conferencia");
   let resultadoChassi;
   try{
    const url=new URL("https://api.fetchbrasil.pro/");
    url.searchParams.set("token",tokenFetch);url.searchParams.set("api","chassi_senatran");url.searchParams.set("query",chassi);
    const resposta=await fetch(url,{method:"GET",headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});
    if(!resposta.ok){console.warn("CCV_CHASSI_HTTP",resposta.status);throw Error("Falha externa");}
    const texto=await resposta.text();if(texto.length>3000000)throw Error("Resposta excede limite");
    const raiz=obj(JSON.parse(texto));
    const central=obj(raiz.api_central);
    const temCentral=Object.hasOwn(raiz,"api_central");
    if(raiz.error===true||raiz.success===false||central.error===true||central.success===false||(temCentral&&central.success!==true)){
     console.warn("CCV_CHASSI_STATUS_NAO_CONFIRMADO");throw Error("Resultado nao confirmado");
    }
    const candidatos=temCentral?[raiz,central,obj(central.data),obj(raiz.data)]:[raiz];
    const dados=candidatos.find(d=>d.error!==true&&d.success!==false&&d.isPesquisado===true&&norm(d.chassi)===chassi&&valid(norm(d.placa))&&typeof d.descricaoMarcaModelo==="string"&&!!d.descricaoMarcaModelo.trim());
    if(!dados){console.warn("CCV_CHASSI_FORMATO_NAO_RECONHECIDO",temCentral?"api_central":"raiz");throw Error("Resultado nao confirmado");}
    const campos:Fields={};
    map(campos,dados,{
     marca_modelo:"descricaoMarcaModelo",cor:"descricaoCor",ano_fabricacao:"anoFabricacao",ano_modelo:"anoModelo",combustivel:"descricaoCombustivel",municipio:"descricaoMunicipioEmplacamento",uf:"ufJurisdicao",tipo:"descricaoTipoVeiculo",categoria:"descricaoCategoria",especie:"descricaoEspecieVeiculo",situacao:"situacao",carroceria:"descricaoTipoCarroceria",potencia:"potencia",cilindradas:"cilindradas",procedencia:"procedencia",lotacao:"lotacao",eixos:"qtdEixos",pbt:"pbt",cmt:"cmt",chassi_remarcado:"descricaoRemarcacaoChassi",restricao_1:"descricaoRestricao1",restricao_2:"descricaoRestricao2",restricao_3:"descricaoRestricao3",restricao_4:"descricaoRestricao4"
    });
    campos.placa=norm(dados.placa);
    for(const [dest,orig] of Object.entries({roubo_furto:"indicadorRouboFurto",leilao:"indicadorLeilao",renajud:"indicadorRestricaoRenajud",comunicacao_venda_ativa:"indicadorComunicacaoVenda",pendencia_crv:"indicadorPendenciaEmissao",indicador_multas:"indicadorMultaRenainf"})){
     if(typeof dados[orig]==="boolean")put(campos,dest,dados[orig]);
    }
    const recalls=[dados.indicadorRecall1,dados.indicadorRecall2,dados.indicadorRecall3,dados.indicadorRecall4];
    if(recalls.some(v=>v===true))campos.recall=true;else if(recalls.every(v=>v===false))campos.recall=false;
    resultadoChassi={chassi,campos};
   }catch{
    console.warn("CCV_CHASSI_FALHA_REQUER_CONFERENCIA");
    const {data:estorno,error:erroEstorno}=await banco.rpc("ccv_falha_consulta_lote",{p_usuario_id:usuario.id,p_consulta_id:inicio.consulta_id,p_sem_cobranca_fornecedor:false});
    if(erroEstorno||!["estornada","ja_estornada"].includes(estorno))return fail(500,"Consulta requer conferencia");
    return fail(502,"Consulta estornada; custo externo em conferencia");
   }
   const {data:resultado,error:erroFinal}=await banco.rpc("ccv_concluir_consulta_chassi",{p_usuario_id:usuario.id,p_consulta_id:inicio.consulta_id,p_resultado:resultadoChassi});
   if(erroFinal||!resultado)return fail(500,"Consulta requer conferencia");
   return reply(200,{sucesso:true,simulacao:false,protocolo:inicio.protocolo,resultado});
  }
  if(!Object.hasOwn(CONFIG,codigo)||!valid(placa)||!uuid(chave)||typeof preco!=="number"||!Number.isSafeInteger(preco)||preco<=0||b.confirmar!==true)return fail(400,"Solicitacao invalida");
  const cfg=CONFIG[codigo];
  // Sem aprovação contratual específica do fornecedor, não reservar nem cobrar.
  const approved=Deno.env.get(cfg.provider==="Fetch Brasil"?"FETCHBRASIL_COMERCIAL_AUTORIZADO":"APIBRASIL_LOTE_COMERCIAL_AUTORIZADO")==="true";
  const token=Deno.env.get(cfg.provider==="Fetch Brasil"?"FETCHBRASIL_TOKEN":"APIBRASIL_TOKEN");
  if(!approved||!token)return fail(503,"Servico indisponivel");
  const client=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
  const {data:{user},error}=await client.auth.getUser(auth.slice(7));
  if(error||!user||!user.email_confirmed_at)return fail(401,"Sessao invalida");
  const db=createClient(base,role,{auth:{persistSession:false,autoRefreshToken:false}});
  // Somente o perfil profissional já validado pela RPC recebe os identificadores técnicos.
  // Não usar dados enviados pelo navegador para decidir o perfil.
  let identificadoresProfissionais=false;
  if(codigo==="consulta_completa"){
   const {data:perfil,error:ep}=await db.from("perfis").select("tipo_acesso").eq("id",user.id).single();
   if(ep||!perfil)return fail(503,"Servico indisponivel");
   identificadoresProfissionais=perfil.tipo_acesso==="despachante";
  }
  const {data:ini,error:ei}=await db.rpc("ccv_iniciar_consulta_lote",{p_usuario_id:user.id,p_codigo:codigo,p_chave_requisicao:chave,p_placa:placa,p_preco_centavos:preco});
  // Diagnóstico exclusivo do Código do CRV; não altera autorização, cobrança ou resposta.
  if(ei&&codigo==="codigo_crv"&&ei.code==="P0001"){
   const conhecidos=new Set(["Sessao invalida","Solicitacao invalida","Servico indisponivel","Profissional nao verificado","Autorizacao documental pendente","Preco alterado","Saldo insuficiente","Solicitacao incompativel","Fornecedor nao integrado","Execucao nao autorizada","Fornecedor indisponivel","Saldo do fornecedor insuficiente","Saldo fornecedor insuficiente","Fornecedor sem saldo","Nenhum fornecedor disponivel","Nenhum fornecedor elegivel","Saldo insuficiente do fornecedor","Saldo insuficiente. Realize uma recarga."]);
   const mensagem=typeof ei.message==="string"?ei.message:"";
   const normal=mensagem.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
   const categoria=normal.includes("fornecedor")?"fornecedor":normal.includes("saldo")?"saldo":normal.includes("profissional")||normal.includes("perfil")?"perfil":normal.includes("documental")||normal.includes("autoriz")?"autorizacao":normal.includes("preco")?"preco":normal.includes("servico")?"servico":normal.includes("reserva")?"reserva":normal.includes("execucao")?"execucao":"outra";
   console.warn("CCV_CRV_RPC_409",JSON.stringify({codigo,etapa:"iniciar_consulta_lote",motivo:conhecidos.has(mensagem)?mensagem:"Falha interna nao classificada",categoria}));
  }
  if(ei){if(ei.code==="P0001"){const safe=["Saldo insuficiente","Autorizacao documental pendente","Preco alterado"];return fail(409,safe.includes(ei.message)?ei.message:"Servico indisponivel");}return fail(500,"Consulta requer conferencia");}
  if(!ini||ini.nova!==true||ini.status!=="processando"||typeof ini.consulta_id!=="string"||typeof ini.protocolo!=="string")return fail(500,"Consulta requer conferencia");
  const id=ini.consulta_id;
  async function refund(noCharge:boolean){try{const {data,error}=await db.rpc("ccv_falha_consulta_lote",{p_usuario_id:user!.id,p_consulta_id:id,p_sem_cobranca_fornecedor:noCharge});return !error&&["estornada","ja_estornada"].includes(data);}catch{return false;}}
  if(ini.custo_centavos!==cfg.cost)return await refund(true)?fail(503,"Servico indisponivel"):fail(500,"Consulta requer conferencia");
  let result;
  let etapaExterna="chamada_fornecedor";
  let httpFornecedor:number|null=null;
  try{
   let res:Response;
   if(cfg.provider==="Fetch Brasil"){
    const url=new URL("https://api.fetchbrasil.pro/");url.searchParams.set("token",token);url.searchParams.set("api",cfg.api);url.searchParams.set("query",codigo==="placa_senatran"?"placa="+placa:placa);
    res=await fetch(url,{method:"GET",headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});
   }else{
    res=await fetch("https://gateway.apibrasil.io/api/v2/consulta/veiculos/credits",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json","Idempotency-Key":chave},body:JSON.stringify({tipo:cfg.api,placa,homolog:false}),redirect:"error",signal:AbortSignal.timeout(20000)});
   }
   httpFornecedor=res.status;
   if(!res.ok)throw Error("Falha externa");
   etapaExterna="ler_resposta";
   const txt=await res.text();if(txt.length>3000000)throw Error("Resposta excede limite");
   etapaExterna="interpretar_json";
   const raw=JSON.parse(txt);
   etapaExterna="validar_resultado";
   if(cfg.provider==="APIBrasil"&&typeof raw.valor_consulta==="number"&&Math.round(raw.valor_consulta*100)!==cfg.cost)throw Error("Custo divergente");
   result=parse(codigo,raw,placa,identificadoresProfissionais);
   if(codigo==="consulta_completa"){
    // Diagnóstico de estrutura: somente nomes de campos e estados, nunca valores.
    const raiz=obj(raw),central=obj(raiz.api_central);
    const v=obj(raiz.veiculo??central.veiculo);
    const lic=obj(v.licenciamento);
    const estado=(o:Obj,k:string)=>{
     if(!Object.hasOwn(o,k))return "ausente";
     const x=o[k];
     if(x===null||x===undefined)return "nulo";
     if(typeof x==="string")return !x.trim()?"vazio":x.length>180?"texto_excede_limite":"texto";
     if(typeof x==="number")return Number.isFinite(x)?"numero":"numero_invalido";
     if(typeof x==="boolean")return "booleano";
     return Array.isArray(x)?"lista":"objeto";
    };
    const chaves=(o:Obj)=>Object.keys(o)
     .filter(k=>/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(k))
     .slice(0,100);
    console.info("CCV_COMPLETA_CAMPOS",JSON.stringify({
     etapa:"comparar_estrutura",
     recebidos:{
      potencia:estado(v,"potencia"),
      pbt:estado(v,"pbt"),
      licenciamento:estado(v,"licenciamento"),
      licenciamento_validade:estado(lic,"validade"),
      licenciamento_ano:estado(lic,"ano"),
      cadastro:estado(v,"cadastrado_em"),
      emplacamento:estado(v,"emplacado_em")
     },
     chaves_veiculo:chaves(v),
     chaves_licenciamento:chaves(lic),
     chaves_licenciamento_raiz:chaves(obj(raiz.licenciamento)),
     extraidos:{
      potencia:Object.hasOwn(result.campos,"potencia"),
      pbt:Object.hasOwn(result.campos,"pbt"),
      licenciamento:Object.hasOwn(result.campos,"licenciamento_validade"),
      licenciamento_ano:result.itens.some(i=>i.codigo==="ano_licenciamento"),
      cadastro:Object.hasOwn(result.campos,"atualizacao"),
      emplacamento:result.itens.some(i=>i.codigo==="emplacado_em")
     }
    }));
   }
  }catch(erro){
   // Somente mensagens fixas: nunca registrar token, placa, URL ou JSON bruto.
   const motivos=["Falha externa","Resposta excede limite","Custo divergente","Consulta nao confirmada","Identificacao divergente","Identificacao ausente","Lista ausente","Dados ausentes","Total ausente","Indicadores ausentes","Dado documental ausente","Servico nao integrado"];
   const motivo=erro instanceof Error&&motivos.includes(erro.message)?erro.message:"Falha de processamento";
   console.error("CCV_LOTE_FALHA",JSON.stringify({codigo,etapa:etapaExterna,http_fornecedor:httpFornecedor,motivo}));
   return await refund(false)?fail(502,"Consulta estornada; custo externo em conferencia"):fail(500,"Consulta requer conferencia");
  }
  // Para o serviço documental, não persistir o código de segurança no histórico comum.
  // O histórico registra apenas o comprovante. O código é entregue uma vez à sessão autorizada.
  const documentoRestrito=codigo==="codigo_crv";
  const resultadoPersistido=documentoRestrito?{placa,campos:{situacao:"Consulta concluída; documento entregue na sessão autorizada"},itens:[]}:result;
  const {data:fim,error:ef}=await db.rpc("ccv_concluir_consulta_lote",{p_usuario_id:user.id,p_consulta_id:id,p_resultado:resultadoPersistido,p_custo_real_milesimos:cfg.cost*10});
  if(ef||fim!=="concluida")return fail(500,"Consulta requer conferencia");
  const {data:seguro,error:es}=await db.rpc("ccv_resultado_lote_interno",{p_usuario_id:user.id,p_consulta_id:id});
  if(es||!seguro)return fail(500,"Consulta requer conferencia");
  if(documentoRestrito){
   // Nunca retornar o JSON bruto, dados do proprietário ou campos de outras consultas.
   return reply(200,{sucesso:true,protocolo:ini.protocolo,resultado:{formato:"ccv_lote_v1",placa,campos:{codigo_seguranca_crv:result.campos.codigo_seguranca_crv},itens:[]}});
  }
  return reply(200,{sucesso:true,protocolo:ini.protocolo,resultado:seguro});
 }catch{return fail(500,"Consulta requer conferencia");}
});
