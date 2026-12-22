export type Status = 'Pendente' | 'Assinado' | 'Rascunho';
export type Signer = {name:string; email:string; status:'Pendente'|'Assinado'; signature?:string; signatureData?:string};
// x, y, w e h são frações da página (0 a 1); page começa em 0; signer é o índice do participante.
export type Field = {id:string; signer:number; page:number; x:number; y:number; w:number; h:number};
export type Doc = {id:string; name:string; createdAt:string; status:Status; signers:Signer[]; fileName?:string; fileData?:string; signature?:string; fields?:Field[]; envelopeId?:string};