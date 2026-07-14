export interface University {
  id: string;
  name: string; // localized
  city: string;
  logoUrl: string | null;
}

export interface College {
  id: string;
  name: string;
}

export interface Department {
  id: string;
  name: string;
  stages: number;
}

export interface Interest {
  id: number;
  slug: string;
  name: string;
  icon: string;
}
