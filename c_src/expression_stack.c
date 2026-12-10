
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#define MAX 512
typedef struct { char items[MAX][64]; int top; } TokenStack;
typedef struct { double items[MAX]; int top; } NumStack;
void ts_init(TokenStack*s){s->top=-1;}
int ts_empty(TokenStack*s){return s->top<0;}
int ts_full(TokenStack*s){return s->top>=MAX-1;}
int ts_push(TokenStack*s,const char*x){if(ts_full(s))return 0;strncpy(s->items[++s->top],x,63);s->items[s->top][63]=0;return 1;}
int ts_pop(TokenStack*s,char*out){if(ts_empty(s))return 0;strcpy(out,s->items[s->top--]);return 1;}
int ts_peek(TokenStack*s,char*out){if(ts_empty(s))return 0;strcpy(out,s->items[s->top]);return 1;}
int prec(const char*x){if(!strcmp(x,"u-")||!strcmp(x,"!"))return 4;if(!strcmp(x,"*")||!strcmp(x,"/")||!strcmp(x,"%"))return 3;if(!strcmp(x,"+")||!strcmp(x,"-"))return 2;return 0;}
int right_assoc(const char*x){return !strcmp(x,"u-")||!strcmp(x,"!");}
int isop(const char*x){return prec(x)>0;}
int tokenize(const char *s,char t[][64],int *count){
    int i=0,n=0;
    while(s[i]){
        if(isspace((unsigned char)s[i])){i++;continue;}
        if(isdigit((unsigned char)s[i])||isalpha((unsigned char)s[i])||s[i]=='_'){
            int j=0; while(isalnum((unsigned char)s[i])||s[i]=='_'||s[i]=='.'){if(j<62)t[n][j++]=s[i];i++;}t[n][j]=0;n++;
        } else if(strchr("+-*/%()",s[i])){
            char c=s[i++]; if(c=='-' && (n==0 || !strcmp(t[n-1],"(")||isop(t[n-1])))strcpy(t[n++],"u-");
            else {t[n][0]=c;t[n][1]=0;n++;}
        } else return 0;
        if(n>=MAX-1)return 0;
    } *count=n;return 1;
}
int to_postfix(char tok[][64],int n,char out[][64],int *on){
    TokenStack s;ts_init(&s);*on=0;
    for(int i=0;i<n;i++){
        if(!strcmp(tok[i],"(")){if(!ts_push(&s,tok[i]))return 0;}
        else if(!strcmp(tok[i],")")){
            char x[64];int found=0;while(ts_pop(&s,x)){if(!strcmp(x,"(")){found=1;break;}strcpy(out[(*on)++],x);}
            if(!found)return 0;
        } else if(isop(tok[i])){
            char x[64];while(ts_peek(&s,x)&&isop(x)&&(prec(x)>prec(tok[i])||(prec(x)==prec(tok[i])&&!right_assoc(tok[i])))){ts_pop(&s,x);strcpy(out[(*on)++],x);}
            if(!ts_push(&s,tok[i]))return 0;
        } else strcpy(out[(*on)++],tok[i]);
    }
    char x[64];while(ts_pop(&s,x)){if(!strcmp(x,"("))return 0;strcpy(out[(*on)++],x);}return 1;
}
int make_prefix(char post[][64],int n,char *out){
    char vals[MAX][1024];int top=-1;
    for(int i=0;i<n;i++){
        if(isop(post[i])){
            if(!strcmp(post[i],"u-")){
                if(top<0)return 0;
                char a[1024];strcpy(a,vals[top--]);
                snprintf(vals[++top],1024,"- %s",a);
            } else {
                if(top<1)return 0;
                char b[1024],a[1024];strcpy(b,vals[top--]);strcpy(a,vals[top--]);
                snprintf(vals[++top],1024,"%s %s %s",post[i],a,b);
            }
        } else strcpy(vals[++top],post[i]);
    }
    if(top!=0)return 0;strcpy(out,vals[0]);return 1;
}
int eval_postfix(char post[][64],int n,double *answer){
    NumStack s;s.top=-1;
    for(int i=0;i<n;i++){
        if(isop(post[i])){
            double v=0;
            if(!strcmp(post[i],"u-")){
                if(s.top<0)return 0; v=-s.items[s.top]; s.items[s.top]=v;
            } else {
                if(s.top<1)return 0;
                double b=s.items[s.top--],a=s.items[s.top--];
                if(!strcmp(post[i],"+"))v=a+b;else if(!strcmp(post[i],"-"))v=a-b;else if(!strcmp(post[i],"*"))v=a*b;else if(!strcmp(post[i],"/")){if(b==0)return -1;v=a/b;}else if(!strcmp(post[i],"%")){if(b==0)return -1;v=(int)a%(int)b;}else return 0;
                s.items[++s.top]=v;
            }
        }else{char *end;double v=strtod(post[i],&end);if(*end)return 2;s.items[++s.top]=v;}
    }
    if(s.top!=0)return 0;*answer=s.items[0];return 1;
}
void print_join(char *dest,char arr[][64],int n){dest[0]=0;for(int i=0;i<n;i++){if(i)strcat(dest," ");strcat(dest,arr[i]);}}
int main(int argc,char**argv){
    const char *expr=argc>1?argv[1]:"(A + B) * C - D / E";
    char tok[MAX][64],post[MAX][64],prefix[8192],poststr[8192];int n=0,pn=0;
    if(!tokenize(expr,tok,&n)||!to_postfix(tok,n,post,&pn)||!make_prefix(post,pn,prefix)){
        printf("{\"ok\":false,\"error\":\"Invalid expression or mismatched parentheses\"}\n");return 0;
    }
    print_join(poststr,post,pn);
    double val=0;int ev=eval_postfix(post,pn,&val);
    printf("{\"ok\":true,\"postfix\":\"%s\",\"prefix\":\"%s\",\"evaluation_status\":%d,\"result\":%.10g,\"tokens\":%d}\n",poststr,prefix,ev,val,pn);
    return 0;
}
