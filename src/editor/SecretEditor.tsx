import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import {
  Bold,
  Italic,
  Heading2,
  List,
  ListOrdered,
  Code,
  Code2,
  Link as LinkIcon,
  Paperclip,
  Loader2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { TiptapDocument } from '@/models'
import { AttachmentExtension } from './AttachmentExtension'
import { AttachmentContext } from './AttachmentContext'

type SecretEditorProps = {
  content: TiptapDocument
  onChange: (doc: TiptapDocument) => void
  onAttach: (file: File) => Promise<void>
  getAttachmentBlob: (attachmentId: string) => Promise<ArrayBuffer | null>
  onRemoveAttachment: (attachmentId: string) => void
  readOnly?: boolean
  attaching?: boolean
}

export function SecretEditor({
  content,
  onChange,
  onAttach,
  getAttachmentBlob,
  onRemoveAttachment,
  readOnly,
  attaching,
}: SecretEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      AttachmentExtension,
    ],
    content,
    editable: !readOnly,
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as TiptapDocument
      if (import.meta.env.DEV) {
        console.log('[ZeroTrust] TipTap JSON', json)
      }
      onChange(json)
    },
    editorProps: {
      attributes: {
        class:
          'prose-vault px-5 py-4 outline-none focus:outline-none text-base leading-relaxed',
      },
    },
  })

  useEffect(() => {
    if (!editor) return
    const current = JSON.stringify(editor.getJSON())
    const next = JSON.stringify(content)
    if (current !== next) {
      editor.commands.setContent(content)
    }
  }, [content, editor])

  useEffect(() => {
    editor?.setEditable(!readOnly)
  }, [editor, readOnly])

  const attachmentActions = useMemo(
    () => ({
      getBlob: getAttachmentBlob,
      onRemove: onRemoveAttachment,
      readOnly: Boolean(readOnly),
    }),
    [getAttachmentBlob, onRemoveAttachment, readOnly],
  )

  if (!editor) return null

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('URL', prev ?? 'https://')
    if (url === null) return
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  return (
    <AttachmentContext.Provider value={attachmentActions}>
      <div className="flex h-full min-h-0 flex-col">
        {!readOnly && (
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-edge px-2 py-1.5">
            <ToolbarButton
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
              label="Bold"
            >
              <Bold className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              label="Italic"
            >
              <Italic className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('heading', { level: 2 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              label="Heading"
            >
              <Heading2 className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              label="Bullet list"
            >
              <List className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('orderedList')}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              label="Ordered list"
            >
              <ListOrdered className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('code')}
              onClick={() => editor.chain().focus().toggleCode().run()}
              label="Code"
            >
              <Code className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('codeBlock')}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              label="Code block"
            >
              <Code2 className="size-4" />
            </ToolbarButton>
            <ToolbarButton active={editor.isActive('link')} onClick={setLink} label="Link">
              <LinkIcon className="size-4" />
            </ToolbarButton>
            <ToolbarButton
              onClick={() => fileRef.current?.click()}
              label="Attach"
              disabled={attaching}
            >
              {attaching ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
            </ToolbarButton>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              disabled={attaching}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void onAttach(file)
              }}
            />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <EditorContent editor={editor} className="min-h-[12rem]" />
        </div>
      </div>
    </AttachmentContext.Provider>
  )
}

function ToolbarButton({
  children,
  onClick,
  active,
  label,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  active?: boolean
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md p-1.5 disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-panel-hover hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
