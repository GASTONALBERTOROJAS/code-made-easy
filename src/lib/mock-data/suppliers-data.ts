export interface SupplierContact {
  country: string;
  phone: string;
  email: string;
  role?: string;
  name?: string;
}

export interface Supplier {
  id: string;
  name: string;
  componentType?: string;
  contacts: SupplierContact[];
  notes: string;
  activeContracts?: number;
}

export const MOCK_SUPPLIERS: Supplier[] = [
  { 
    id: "S-001", 
    name: "Ilsenburger Grobblech", 
    contacts: [{ country: "DE", phone: "+49 39452 85-0", email: "sales@ilsenburger.de" }], 
    notes: "Principal proveedor de chapa gruesa en Europa Central." 
  },
  { 
    id: "S-002", 
    name: "ArcelorMittal", 
    contacts: [
      { country: "ES", phone: "+34 985 12 60 00", email: "contacto.asturias@arcelormittal.com" },
      { country: "FR", phone: "+33 1 71 92 00 00", email: "france@arcelormittal.com" },
      { country: "DE", phone: "+49 421 648 0", email: "bremen@arcelormittal.com" }
    ], 
    notes: "Suministro estratégico para proyectos en el sur de Europa." 
  },
  { 
    id: "S-003", 
    name: "NLMK Clabecq", 
    contacts: [{ country: "BE", phone: "+32 2 391 91 00", email: "sales.clabecq@eu.nlmk.com" }], 
    notes: "Especialistas en chapa de alta resistencia y abrasión." 
  },
  { 
    id: "S-004", 
    name: "SSAB", 
    contacts: [
      { country: "SE", phone: "+46 8 45 45 700", email: "contact@ssab.com" },
      { country: "FI", phone: "+358 20 59 11", email: "raahe@ssab.com" }
    ], 
    notes: "Proveedor clave de aceros de altas prestaciones climáticas." 
  },
  { 
    id: "S-005", 
    name: "Dillinger Hütte", 
    contacts: [{ country: "DE", phone: "+49 6831 47 0", email: "info@dillinger.biz" }], 
    notes: "Líder en chapas extra gruesas para offshore." 
  },
  { 
    id: "S-006", 
    name: "Baosteel", 
    contacts: [{ country: "CN", phone: "+86 21 2664 7000", email: "export@baosteel.com" }], 
    notes: "Suministro de alto volumen para Asia." 
  },
  { 
    id: "S-007", 
    name: "Shagang", 
    contacts: [{ country: "CN", phone: "+86 512 5856 8800", email: "sales@shagang.cn" }], 
    notes: "Alternativa competitiva en precio para torres terrestres." 
  },
  { 
    id: "S-008", 
    name: "Dongkuk Steel", 
    contacts: [{ country: "KR", phone: "+82 2 317 1114", email: "global@dongkuk.com" }], 
    notes: "Excelente calidad superficial y plazos de entrega confiables." 
  },
  { 
    id: "S-009", 
    name: "Usiminas", 
    contacts: [{ country: "BR", phone: "+55 31 3499-8000", email: "contato@usiminas.com" }], 
    notes: "Socio estratégico principal para proyectos en LATAM." 
  },
];
