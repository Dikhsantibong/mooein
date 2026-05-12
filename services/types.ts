export interface TemplateFrame {
    id: number;
    order: number;
    x: number;
    y: number;
    width: number;
    height: number;
    shape: 'rect' | 'circle' | 'heart' | 'star' | 'custom' | string;
    path_data: string | null;
    mask: string | null;
    angle?: number;
}

export interface Template {
    id: number;
    name: string;
    category?: string;
    template_image: string;
    frame_count: number;
    paper_size: {
        name: string;
        width_mm: number;
        height_mm: number;
    };
    frames?: TemplateFrame[];
}
