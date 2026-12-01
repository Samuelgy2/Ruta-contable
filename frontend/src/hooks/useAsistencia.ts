import { useState, useCallback, useEffect, useRef } from 'react';
import { asistenciaService } from '../services/asistenciaService';

export interface AsistenciaItem {
  id_asistencia: number;
  id_socio: number;
  socio_nombre: string | null;
  socio_documento: string | null;
  fecha: string;
  tipo_entrenamiento: string | null;
  estado: 'Presente' | 'Ausente' | 'Justificado' | 'Tarde';
  observacion: string | null;
  registrado_by: number | null;
  created_at: string;
}

export interface AlertaAsistencia {
  idSocio: number;
  socioNombre: string;
  inasistenciasAcumuladas: number;
  inasistenciasConsecutivas: number;
  motivo: 'consecutiva' | 'acumulada';
}

// Filtros del listado; page y limit piden una sola página al backend.
export interface FiltrosAsistencia {
  idSocio?: string | number;
  estado?: string;
  fechaInicio?: string;
  fechaFin?: string;
  search?: string;
  page?: number;
  limit?: number;
}

interface UseAsistenciaResult {
  /** Registros de la página pedida (o la lista completa si no se pagina). */
  asistencia: AsistenciaItem[];
  /** Total de registros que cumplen los filtros, según el backend. */
  total: number;
  alertas: AlertaAsistencia[];
  loading: boolean;
  error: string | null;
  /** Sin argumentos repite la última consulta (mismos filtros y página). */
  fetchAsistencia: (filtros?: FiltrosAsistencia) => Promise<void>;
  fetchAlertas: () => Promise<void>;
  createAsistencia: (data: Partial<AsistenciaItem>) => Promise<{ success: boolean; message: string }>;
  updateAsistencia: (id: number, data: Partial<AsistenciaItem>) => Promise<{ success: boolean; message: string }>;
  removeAsistencia: (id: number) => Promise<{ success: boolean; message: string }>;
  saveChecklist: (data: ChecklistPayload) => Promise<{ success: boolean; message: string }>;
}

export interface ChecklistPayload {
  fecha: string;
  tipoEntrenamiento?: string;
  registros: { idSocio: number; estado: AsistenciaItem['estado']; observacion?: string }[];
}

export function useAsistencia(): UseAsistenciaResult {
  const [asistencia, setAsistencia] = useState<AsistenciaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [alertas, setAlertas] = useState<AlertaAsistencia[]>([]);
  // Sólo la primera carga: al cambiar de página se conserva la tabla visible.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Última consulta, para que crear/editar/eliminar recarguen la misma página.
  const ultimosFiltros = useRef<FiltrosAsistencia>({});
  // Evita que una respuesta lenta pise a otra más reciente.
  const peticion = useRef(0);

  const fetchAsistencia = useCallback(async (filtros?: FiltrosAsistencia) => {
    if (filtros) ultimosFiltros.current = filtros;
    const id = ++peticion.current;
    try {
      setError(null);
      const response = await asistenciaService.getAll(ultimosFiltros.current);
      if (id !== peticion.current) return;
      if (response.success) {
        const filas: AsistenciaItem[] = response.data || [];
        setAsistencia(filas);
        setTotal(response.paginacion?.total ?? filas.length);
      } else {
        setError(response.message || 'Error al cargar asistencia');
      }
    } catch (err: any) {
      if (id === peticion.current) {
        setError(err.response?.data?.message || err.message || 'Error al cargar asistencia');
      }
    } finally {
      if (id === peticion.current) setLoading(false);
    }
  }, []);

  const fetchAlertas = useCallback(async () => {
    try {
      const response = await asistenciaService.getAlertas();
      if (response.success) setAlertas(response.data || []);
    } catch {
      // silencioso: no bloquea el listado principal
    }
  }, []);

  // El listado lo pide la vista con sus filtros y su página; aquí sólo las alertas.
  useEffect(() => { fetchAlertas(); }, [fetchAlertas]);

  const createAsistencia = async (data: Partial<AsistenciaItem>) => {
    try {
      const response = await asistenciaService.create(data);
      if (response.success) {
        await fetchAsistencia();
        await fetchAlertas();
        return { success: true, message: response.message || 'Asistencia registrada' };
      }
      return { success: false, message: response.message || 'Error al registrar asistencia' };
    } catch (err: any) {
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  const updateAsistencia = async (id: number, data: Partial<AsistenciaItem>) => {
    try {
      const response = await asistenciaService.update(id, data);
      if (response.success) {
        await fetchAsistencia();
        await fetchAlertas();
        return { success: true, message: response.message || 'Asistencia actualizada' };
      }
      return { success: false, message: response.message || 'Error al actualizar asistencia' };
    } catch (err: any) {
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  const removeAsistencia = async (id: number) => {
    try {
      const response = await asistenciaService.remove(id);
      if (response.success) {
        await fetchAsistencia();
        await fetchAlertas();
        return { success: true, message: response.message || 'Asistencia eliminada' };
      }
      return { success: false, message: response.message || 'Error al eliminar asistencia' };
    } catch (err: any) {
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  const saveChecklist = async (data: ChecklistPayload) => {
    try {
      const response = await asistenciaService.saveChecklist(data);
      if (response.success) {
        await fetchAsistencia();
        await fetchAlertas();
        return { success: true, message: response.message || 'Lista guardada' };
      }
      return { success: false, message: response.message || 'Error al guardar la lista' };
    } catch (err: any) {
      return { success: false, message: err.response?.data?.message || err.message };
    }
  };

  return { asistencia, total, alertas, loading, error, fetchAsistencia, fetchAlertas, createAsistencia, updateAsistencia, removeAsistencia, saveChecklist };
}
