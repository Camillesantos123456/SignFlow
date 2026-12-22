export type Status = 'Pendente' | 'Assinado' | 'Rascunho';
export type Signer = {name:string; email:string; status:'Pendente'|'Assinado'};
export type Doc = {id:string; name:string; createdAt:string; status:Status; signers:Signer[]; fileName?:string; fileData?:string; signature?:string; signatureData?:string};