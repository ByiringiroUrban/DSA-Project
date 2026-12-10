
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

typedef enum { NODE_NUM, NODE_VAR, NODE_OP } Kind;
typedef struct Node {
    Kind kind;
    char text[64];
    struct Node *left, *right;
} Node;

static const char *src;
static int pos, failed;
static char error_msg[160];

void skip_ws(void){ while(src[pos] && isspace((unsigned char)src[pos])) pos++; }
int match(const char *s){
    skip_ws(); size_t n=strlen(s);
    if(strncmp(src+pos,s,n)==0){ pos+=(int)n; return 1; }
    return 0;
}
Node *make_node(Kind k,const char *t,Node *l,Node *r){
    Node *n=(Node*)calloc(1,sizeof(Node));
    if(!n){ snprintf(error_msg,sizeof(error_msg),"Out of memory"); failed=1; return NULL; }
    n->kind=k; snprintf(n->text,sizeof(n->text),"%s",t); n->left=l; n->right=r; return n;
}
Node *parse_or(void);
Node *parse_primary(void){
    skip_ws();
    if(match("(")){
        Node *n=parse_or();
        if(!match(")")){ failed=1; snprintf(error_msg,sizeof(error_msg),"Missing closing parenthesis"); }
        return n;
    }
    skip_ws();
    if(isalpha((unsigned char)src[pos]) || src[pos]=='_'){
        char b[64]; int i=0;
        while(isalnum((unsigned char)src[pos]) || src[pos]=='_'){ if(i<62)b[i++]=src[pos]; pos++; }
        b[i]=0; return make_node(NODE_VAR,b,NULL,NULL);
    }
    if(isdigit((unsigned char)src[pos])){
        char b[64]; int i=0;
        while(isdigit((unsigned char)src[pos])){ if(i<62)b[i++]=src[pos]; pos++; }
        b[i]=0; return make_node(NODE_NUM,b,NULL,NULL);
    }
    failed=1; snprintf(error_msg,sizeof(error_msg),"Expected a variable, number, or '('"); return NULL;
}
Node *parse_unary(void){
    if(match("!")) return make_node(NODE_OP,"!",parse_unary(),NULL);
    return parse_primary();
}
Node *parse_rel(void){
    Node *n=parse_unary();
    while(!failed){
        if(match("<")) n=make_node(NODE_OP,"<",n,parse_unary());
        else if(match(">")) n=make_node(NODE_OP,">",n,parse_unary());
        else break;
    } return n;
}
Node *parse_eq(void){
    Node *n=parse_rel();
    while(!failed){
        if(match("==")) n=make_node(NODE_OP,"==",n,parse_rel());
        else break;
    } return n;
}
Node *parse_and(void){
    Node *n=parse_eq();
    while(!failed){ if(match("&&")) n=make_node(NODE_OP,"&&",n,parse_eq()); else break; }
    return n;
}
Node *parse_or(void){
    Node *n=parse_and();
    while(!failed){ if(match("||")) n=make_node(NODE_OP,"||",n,parse_and()); else break; }
    return n;
}
void destroy(Node*n){ if(!n)return; destroy(n->left); destroy(n->right); free(n); }
void traversal(Node*n,int mode,int *first){
    if(!n)return;
    if(mode==0){ if(!*first)printf(" "); printf("%s",n->text); *first=0; }
    traversal(n->left,mode,first);
    if(mode==1){ if(!*first)printf(" "); printf("%s",n->text); *first=0; }
    traversal(n->right,mode,first);
    if(mode==2){ if(!*first)printf(" "); printf("%s",n->text); *first=0; }
}
int count_nodes(Node*n){ return n?1+count_nodes(n->left)+count_nodes(n->right):0; }
int height(Node*n){ if(!n)return 0; int a=height(n->left),b=height(n->right); return 1+(a>b?a:b); }
int getvar(const char *name,int moisture,int dry,int wet,int *ok){
    if(!strcmp(name,"moisture"))return moisture;
    if(!strcmp(name,"dry_soil"))return dry;
    if(!strcmp(name,"soil_wet"))return wet;
    *ok=0; return 0;
}
int eval(Node*n,int m,int d,int w,int *ok){
    if(!n){*ok=0;return 0;}
    if(n->kind==NODE_NUM)return atoi(n->text);
    if(n->kind==NODE_VAR)return getvar(n->text,m,d,w,ok);
    int a=eval(n->left,m,d,w,ok);
    if(!strcmp(n->text,"!"))return !a;
    int b=eval(n->right,m,d,w,ok);
    if(!strcmp(n->text,"&&"))return (a!=0)&&(b!=0);
    if(!strcmp(n->text,"||"))return (a!=0)||(b!=0);
    if(!strcmp(n->text,"<"))return a<b;
    if(!strcmp(n->text,">"))return a>b;
    if(!strcmp(n->text,"=="))return a==b;
    *ok=0; return 0;
}
int main(int argc,char**argv){
    const char *expr=argc>1?argv[1]:"(moisture < 35 || dry_soil == 1) && !soil_wet";
    int m=argc>2?atoi(argv[2]):32, d=argc>3?atoi(argv[3]):0, w=argc>4?atoi(argv[4]):0;
    src=expr; pos=0; failed=0; error_msg[0]=0;
    Node *root=parse_or(); skip_ws();
    if(!failed && src[pos]){failed=1;snprintf(error_msg,sizeof(error_msg),"Unexpected text near: %.30s",src+pos);}
    if(failed || !root){
        printf("{\"ok\":false,\"error\":\"%s\"}\n",error_msg[0]?error_msg:"Invalid expression");
        destroy(root); return 0;
    }
    int ok=1, result=eval(root,m,d,w,&ok);
    if(!ok){
        printf("{\"ok\":false,\"error\":\"Unknown variable. Allowed names: moisture, dry_soil, soil_wet\"}\n");
        destroy(root); return 0;
    }
    printf("{\"ok\":true,\"preorder\":\""); int f=1; traversal(root,0,&f);
    printf("\",\"inorder\":\""); f=1; traversal(root,1,&f);
    printf("\",\"postorder\":\""); f=1; traversal(root,2,&f);
    printf("\",\"nodes\":%d,\"height\":%d,\"result\":%d,\"tac\":\"",count_nodes(root),height(root),result);
    printf("t1 = moisture(%d) < 35\\nt2 = dry_soil(%d) == 1\\nt3 = t1 || t2\\nt4 = !soil_wet(%d)\\nt5 = t3 && t4\\nRESULT = %d",m,d,w,result);
    printf("\"}\n"); destroy(root); return 0;
}
