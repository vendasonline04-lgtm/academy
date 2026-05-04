import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Paperclip, Link2, MessageSquare, Megaphone, Trash2, Send, Upload, Plus } from "lucide-react";
import { toast } from "sonner";

type Resource = { id: string; lesson_id: string; kind: "file" | "link"; title: string; url: string; sort_order: number };
type Note = { id: string; lesson_id: string; body: string; created_at: string };
type Comment = { id: string; lesson_id: string; user_id: string; parent_id: string | null; body: string; created_at: string };
type ProfileMap = Record<string, { full_name: string | null }>;

export function LessonExtras({ lessonId, userId, isAdmin, showQA = true, layout = "tabs" }: { lessonId: string; userId: string; isAdmin: boolean; showQA?: boolean; layout?: "tabs" | "stacked" }) {
  const [resources, setResources] = useState<Resource[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [profiles, setProfiles] = useState<ProfileMap>({});

  const [newComment, setNewComment] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  // admin form state
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [noteBody, setNoteBody] = useState("");

  const load = async () => {
    const [{ data: r }, { data: n }, { data: c }] = await Promise.all([
      supabase.from("lesson_resources").select("*").eq("lesson_id", lessonId).order("sort_order"),
      supabase.from("lesson_admin_notes").select("*").eq("lesson_id", lessonId).order("created_at", { ascending: false }),
      supabase.from("lesson_comments").select("*").eq("lesson_id", lessonId).order("created_at"),
    ]);
    setResources((r ?? []) as Resource[]);
    setNotes((n ?? []) as Note[]);
    const cs = (c ?? []) as Comment[];
    setComments(cs);
    const ids = Array.from(new Set(cs.map((x) => x.user_id)));
    if (ids.length) {
      const { data: p } = await supabase.from("profiles").select("user_id, full_name").in("user_id", ids);
      const map: ProfileMap = {};
      (p ?? []).forEach((x) => (map[x.user_id] = { full_name: x.full_name }));
      setProfiles(map);
    } else setProfiles({});
  };

  useEffect(() => { load(); }, [lessonId]);

  // ---- Admin: upload file
  const onFileUpload = async (file: File) => {
    if (!file) return;
    setUploading(true);
    const path = `${lessonId}/${crypto.randomUUID()}-${file.name}`;
    const { error } = await supabase.storage.from("lesson-files").upload(path, file, { contentType: file.type });
    if (error) { setUploading(false); return toast.error(error.message); }
    const { data } = supabase.storage.from("lesson-files").getPublicUrl(path);
    const { error: e2 } = await supabase.from("lesson_resources").insert({
      lesson_id: lessonId, kind: "file", title: resTitle || file.name, url: data.publicUrl, sort_order: resources.length,
    });
    setUploading(false);
    if (e2) return toast.error(e2.message);
    toast.success("Arquivo adicionado");
    setResTitle("");
    load();
  };

  const addLink = async () => {
    if (!resTitle || !resUrl) return toast.error("Título e URL obrigatórios");
    const { error } = await supabase.from("lesson_resources").insert({
      lesson_id: lessonId, kind: "link", title: resTitle, url: resUrl, sort_order: resources.length,
    });
    if (error) return toast.error(error.message);
    toast.success("Link adicionado");
    setResTitle(""); setResUrl(""); load();
  };

  const removeResource = async (id: string) => {
    if (!confirm("Remover este recurso?")) return;
    const { error } = await supabase.from("lesson_resources").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  const addNote = async () => {
    if (!noteBody.trim()) return;
    const { error } = await supabase.from("lesson_admin_notes").insert({ lesson_id: lessonId, body: noteBody.trim() });
    if (error) return toast.error(error.message);
    setNoteBody(""); load();
  };

  const removeNote = async (id: string) => {
    if (!confirm("Excluir comentário?")) return;
    const { error } = await supabase.from("lesson_admin_notes").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  // ---- Comments
  const submitComment = async (parent_id: string | null, body: string, clear: () => void) => {
    if (!body.trim()) return;
    const { error } = await supabase.from("lesson_comments").insert({
      lesson_id: lessonId, user_id: userId, parent_id, body: body.trim(),
    });
    if (error) return toast.error(error.message);
    clear(); load();
  };

  const removeComment = async (id: string) => {
    if (!confirm("Excluir esta dúvida?")) return;
    const { error } = await supabase.from("lesson_comments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  const roots = comments.filter((c) => !c.parent_id);
  const repliesOf = (id: string) => comments.filter((c) => c.parent_id === id);
  const nameOf = (uid: string) => profiles[uid]?.full_name || "Aluno";

  const resourcesBlock = (
    <div className="space-y-3">
          {resources.length === 0 && !isAdmin && <p className="text-sm text-muted-foreground">Nenhum material disponível.</p>}
          {resources.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-3">
              {r.kind === "file" ? <Paperclip className="h-4 w-4 text-primary" /> : <Link2 className="h-4 w-4 text-primary" />}
              <a href={r.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-sm font-medium hover:underline">{r.title}</a>
              {isAdmin && <Button size="icon" variant="ghost" onClick={() => removeResource(r.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
            </div>
          ))}
          {isAdmin && (
            <div className="rounded-lg border border-primary/30 bg-card/50 p-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Adicionar material</p>
              <Input placeholder="Título" value={resTitle} onChange={(e) => setResTitle(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex">
                  <input type="file" className="hidden" onChange={(e) => e.target.files && onFileUpload(e.target.files[0])} />
                  <Button asChild size="sm" disabled={uploading}><span><Upload className="mr-1 h-4 w-4" />{uploading ? "Enviando..." : "Enviar arquivo"}</span></Button>
                </label>
                <div className="flex flex-1 gap-2 min-w-[200px]">
                  <Input placeholder="https://..." value={resUrl} onChange={(e) => setResUrl(e.target.value)} />
                  <Button size="sm" onClick={addLink}><Plus className="mr-1 h-4 w-4" />Link</Button>
                </div>
              </div>
            </div>
          )}
    </div>
  );

  const notesBlock = (
    <div className="space-y-3">
          {isAdmin && (
            <div className="rounded-lg border border-primary/30 bg-card/50 p-3 space-y-2">
              <Textarea rows={2} placeholder="Escreva um comentário/aviso para os alunos..." value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
              <Button size="sm" onClick={addNote} className="bg-gradient-primary text-primary-foreground"><Send className="mr-1 h-4 w-4" />Publicar</Button>
            </div>
          )}
          {notes.length === 0 && <p className="text-sm text-muted-foreground">Nenhum comentário do instrutor.</p>}
          {notes.map((n) => (
            <div key={n.id} className="rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-start gap-2">
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p className="flex-1 whitespace-pre-line text-sm">{n.body}</p>
                {isAdmin && <Button size="icon" variant="ghost" onClick={() => removeNote(n.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("pt-BR")}</p>
            </div>
          ))}
    </div>
  );

  const qaBlock = (
    <div className="space-y-4">
          <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2">
            <Textarea rows={2} placeholder="Tire sua dúvida sobre esta aula..." value={newComment} onChange={(e) => setNewComment(e.target.value)} />
            <Button size="sm" onClick={() => submitComment(null, newComment, () => setNewComment(""))} className="bg-gradient-primary text-primary-foreground"><Send className="mr-1 h-4 w-4" />Enviar dúvida</Button>
          </div>

          {roots.length === 0 && <p className="text-sm text-muted-foreground">Seja o primeiro a perguntar.</p>}

          {roots.map((c) => (
            <div key={c.id} className="rounded-lg border border-border/60 bg-card p-3">
              <div className="flex items-start gap-3">
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-xs font-bold text-primary-foreground">
                  {(nameOf(c.user_id)[0] ?? "A").toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{nameOf(c.user_id)}</p>
                    {(c.user_id === userId || isAdmin) && (
                      <Button size="icon" variant="ghost" onClick={() => removeComment(c.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm">{c.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(c.created_at).toLocaleString("pt-BR")}</p>
                  <button onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} className="mt-2 text-xs font-semibold text-primary hover:underline">
                    {replyTo === c.id ? "Cancelar" : "Responder"}
                  </button>

                  {repliesOf(c.id).map((r) => (
                    <div key={r.id} className="mt-3 ml-4 rounded-lg border-l-2 border-primary/40 bg-muted/30 p-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold">{nameOf(r.user_id)}</p>
                        {(r.user_id === userId || isAdmin) && (
                          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => removeComment(r.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                        )}
                      </div>
                      <p className="mt-1 whitespace-pre-line text-sm">{r.body}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("pt-BR")}</p>
                    </div>
                  ))}

                  {replyTo === c.id && (
                    <div className="mt-3 ml-4 space-y-2">
                      <Textarea rows={2} placeholder="Sua resposta..." value={replyText} onChange={(e) => setReplyText(e.target.value)} />
                      <Button size="sm" onClick={() => submitComment(c.id, replyText, () => { setReplyText(""); setReplyTo(null); })}>
                        <Send className="mr-1 h-3 w-3" />Responder
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
    </div>
  );

  if (layout === "stacked") {
    return (
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center"><Paperclip className="mr-2 h-4 w-4" />Materiais</p>
          {resourcesBlock}
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center"><Megaphone className="mr-2 h-4 w-4" />Comentário da Aula</p>
          {notesBlock}
        </div>
        {showQA && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center"><MessageSquare className="mr-2 h-4 w-4" />Dúvidas</p>
            {qaBlock}
          </div>
        )}
      </div>
    );
  }

  return (
    <Card className="mt-6 border-border/60 bg-gradient-card p-4 md:p-6">
      <Tabs defaultValue="resources">
        <TabsList>
          <TabsTrigger value="resources"><Paperclip className="mr-2 h-4 w-4" />Materiais</TabsTrigger>
          <TabsTrigger value="notes"><Megaphone className="mr-2 h-4 w-4" />Comentários</TabsTrigger>
          {showQA && <TabsTrigger value="qa"><MessageSquare className="mr-2 h-4 w-4" />Dúvidas</TabsTrigger>}
        </TabsList>
        <TabsContent value="resources" className="mt-4">{resourcesBlock}</TabsContent>
        <TabsContent value="notes" className="mt-4">{notesBlock}</TabsContent>
        {showQA && <TabsContent value="qa" className="mt-4">{qaBlock}</TabsContent>}
      </Tabs>
    </Card>
  );
}