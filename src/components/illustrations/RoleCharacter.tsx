import type { Role } from '@/lib/roles';
import { Admin } from './Admin';
import { Cashier } from './Cashier';
import type { CharacterProps } from './CharacterFrame';
import { Doctor } from './Doctor';
import { LabTechnician } from './LabTechnician';
import { Nurse } from './Nurse';
import { Pharmacist } from './Pharmacist';
import { Receptionist } from './Receptionist';

/** The character shown beside the dashboard greeting. Every role has its own. */
export function RoleCharacter({ role, ...frame }: CharacterProps & { role: Role }) {
  switch (role) {
    case 'admin':
      return <Admin {...frame} />;
    case 'receptionist':
      return <Receptionist pose="wave" {...frame} />;
    case 'nurse':
      return <Nurse {...frame} />;
    case 'doctor':
      return <Doctor pose="thumbsUp" {...frame} />;
    case 'lab_tech':
      return <LabTechnician {...frame} />;
    case 'pharmacist':
      return <Pharmacist {...frame} />;
    case 'cashier':
      return <Cashier {...frame} />;
  }
}
